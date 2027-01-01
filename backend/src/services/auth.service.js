const crypto = require('crypto');
const { prisma } = require('../config/database');
const environment = require('../config/environment');
const logger = require('../utils/logger');
const { hashPassword, comparePassword } = require('../utils/password');
const {
  signToken,
  generateRefreshTokenPair,
  hashOpaqueToken,
} = require('../utils/jwt');
const { sanitizeUser } = require('../utils/userSerializer');
const AppError = require('../utils/AppError');

/**
 * Register a new DONOR, NGO, or VOLUNTEER user with role-specific profile.
 * Admin registration is strictly blocked on public signup.
 */
async function registerUser(data) {
  if (data.role === 'ADMIN') {
    throw new AppError(
      'Administrator accounts cannot be created via public registration.',
      403
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: data.email },
  });

  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const passwordHash = await hashPassword(data.password);

  const createdUser = await prisma.$transaction(async (tx) => {
    const fullName =
      data.role === 'NGO' ? data.contactPerson : data.fullName;

    const user = await tx.user.create({
      data: {
        email: data.email,
        passwordHash,
        fullName,
        phone: data.phone,
        role: data.role,
        isActive: true,
      },
    });

    if (data.role === 'DONOR') {
      await tx.donorProfile.create({
        data: {
          userId: user.id,
          organizationName: data.organizationName,
          businessType: data.businessType || 'General',
          address: data.address,
          latitude: data.latitude ?? null,
          longitude: data.longitude ?? null,
        },
      });
    } else if (data.role === 'NGO') {
      await tx.nGOProfile.create({
        data: {
          userId: user.id,
          organizationName: data.organizationName,
          contactPerson: data.contactPerson,
          registrationNumber: data.registrationNumber || null,
          address: data.address,
          serviceArea: data.serviceArea,
          latitude: data.latitude ?? null,
          longitude: data.longitude ?? null,
          capacity: data.capacity ?? null,
          isVerified: false, // Always unverified on initial registration
        },
      });
    } else if (data.role === 'VOLUNTEER') {
      await tx.volunteerProfile.create({
        data: {
          userId: user.id,
          address: data.address || null,
          serviceArea: data.serviceArea || null,
          vehicleType: data.vehicleType || null,
          isAvailable: data.isAvailable ?? true,
          currentLatitude: data.currentLatitude ?? null,
          currentLongitude: data.currentLongitude ?? null,
        },
      });
    }

    return tx.user.findUnique({
      where: { id: user.id },
      include: {
        donorProfile: true,
        ngoProfile: true,
        volunteerProfile: true,
      },
    });
  });

  const token = signToken({ userId: createdUser.id, role: createdUser.role });
  const refresh = generateRefreshTokenPair();
  await prisma.user.update({
    where: { id: createdUser.id },
    data: { refreshTokenHash: refresh.hash, refreshTokenExpiresAt: refresh.expiresAt },
  }).catch(() => {});

  return {
    user: sanitizeUser(createdUser),
    token,
    refreshToken: refresh.token,
  };
}

/**
 * Authenticate an existing user by email and password.
 */
async function loginUser({ email, password }) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      donorProfile: true,
      ngoProfile: true,
      volunteerProfile: true,
    },
  });

  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isPasswordValid = await comparePassword(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (user.isBlockedForever) {
    throw new AppError(
      'This account has been permanently blocked by an administrator.',
      403
    );
  }

  if (!user.isActive) {
    throw new AppError(
      'Account is deactivated. Please contact an administrator.',
      403
    );
  }

  const token = signToken({ userId: user.id, role: user.role });
  const refresh = generateRefreshTokenPair();
  await prisma.user.update({
    where: { id: user.id },
    data: { refreshTokenHash: refresh.hash, refreshTokenExpiresAt: refresh.expiresAt },
  }).catch(() => {});

  return {
    user: sanitizeUser(user),
    token,
    refreshToken: refresh.token,
  };
}

/**
 * Retrieve the authenticated user's profile.
 */
async function getProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      donorProfile: true,
      ngoProfile: true,
      volunteerProfile: true,
    },
  });

  if (!user) {
    throw new AppError('User profile not found.', 404);
  }

  return sanitizeUser(user);
}

/**
 * Update only the authenticated user's own account & role-specific profile.
 */
async function updateProfile(userId, role, updates) {
  const updatedUser = await prisma.$transaction(async (tx) => {
    const userUpdates = {};
    if (updates.fullName !== undefined) userUpdates.fullName = updates.fullName;
    if (updates.phone !== undefined) userUpdates.phone = updates.phone;

    if (Object.keys(userUpdates).length > 0) {
      await tx.user.update({
        where: { id: userId },
        data: userUpdates,
      });
    }

    if (role === 'DONOR') {
      const donorUpdates = {};
      if (updates.organizationName !== undefined)
        donorUpdates.organizationName = updates.organizationName;
      if (updates.businessType !== undefined)
        donorUpdates.businessType = updates.businessType;
      if (updates.address !== undefined) donorUpdates.address = updates.address;
      if (updates.latitude !== undefined) donorUpdates.latitude = updates.latitude;
      if (updates.longitude !== undefined) donorUpdates.longitude = updates.longitude;

      if (Object.keys(donorUpdates).length > 0) {
        await tx.donorProfile.update({
          where: { userId },
          data: donorUpdates,
        });
      }
    } else if (role === 'NGO') {
      const ngoUpdates = {};
      if (updates.organizationName !== undefined)
        ngoUpdates.organizationName = updates.organizationName;
      if (updates.contactPerson !== undefined)
        ngoUpdates.contactPerson = updates.contactPerson;
      if (updates.registrationNumber !== undefined)
        ngoUpdates.registrationNumber = updates.registrationNumber;
      if (updates.address !== undefined) ngoUpdates.address = updates.address;
      if (updates.serviceArea !== undefined)
        ngoUpdates.serviceArea = updates.serviceArea;
      if (updates.latitude !== undefined) ngoUpdates.latitude = updates.latitude;
      if (updates.longitude !== undefined) ngoUpdates.longitude = updates.longitude;
      if (updates.capacity !== undefined) ngoUpdates.capacity = updates.capacity;
      if (updates.preferredCategories !== undefined)
        ngoUpdates.preferredCategories = updates.preferredCategories;
      if (updates.requiredQuantity !== undefined)
        ngoUpdates.requiredQuantity = updates.requiredQuantity;
      if (updates.currentRequirements !== undefined)
        ngoUpdates.currentRequirements = updates.currentRequirements;

      if (Object.keys(ngoUpdates).length > 0) {
        await tx.nGOProfile.update({
          where: { userId },
          data: ngoUpdates,
        });
      }
    } else if (role === 'VOLUNTEER') {
      const volunteerUpdates = {};
      if (updates.address !== undefined) volunteerUpdates.address = updates.address;
      if (updates.serviceArea !== undefined)
        volunteerUpdates.serviceArea = updates.serviceArea;
      if (updates.vehicleType !== undefined)
        volunteerUpdates.vehicleType = updates.vehicleType;
      if (updates.isAvailable !== undefined)
        volunteerUpdates.isAvailable = updates.isAvailable;
      if (updates.currentLatitude !== undefined)
        volunteerUpdates.currentLatitude = updates.currentLatitude;
      if (updates.currentLongitude !== undefined)
        volunteerUpdates.currentLongitude = updates.currentLongitude;

      if (Object.keys(volunteerUpdates).length > 0) {
        await tx.volunteerProfile.update({
          where: { userId },
          data: volunteerUpdates,
        });
      }
    }

    return tx.user.findUnique({
      where: { id: userId },
      include: {
        donorProfile: true,
        ngoProfile: true,
        volunteerProfile: true,
      },
    });
  });

  return sanitizeUser(updatedUser);
}

function hashResetToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

/**
 * Generate a single-use 256-bit password reset token (30-minute expiry).
 * Stores only the SHA-256 hash and always returns a generic response to avoid email enumeration.
 */
async function requestPasswordReset(email) {
  const genericMessage =
    'If an account exists with that email address, password reset instructions have been issued.';

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.isBlockedForever) {
    return { message: genericMessage };
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: expiresAt,
    },
  });

  // Optional webhook integration for transactional email providers (SendGrid/Resend/SES/etc.)
  if (process.env.EMAIL_WEBHOOK_URL) {
    try {
      const clientOrigin = Array.isArray(environment.allowedOrigins)
        ? environment.allowedOrigins[0]
        : environment.clientUrl;
      await fetch(process.env.EMAIL_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          to: user.email,
          subject: 'FoodCircle Password Reset',
          resetUrl: `${clientOrigin}/login?resetToken=${rawToken}`,
          expiresAt: expiresAt.toISOString(),
        }),
      });
    } catch (err) {
      logger.warn(`Password reset webhook failed: ${err.message}`);
    }
  } else if (environment.nodeEnv !== 'production') {
    logger.info(`[DEV] Password reset token generated for ${user.email} (expires ${expiresAt.toISOString()})`);
  }

  return {
    message: genericMessage,
    ...(environment.nodeEnv !== 'production' ? { devResetToken: rawToken } : {}),
  };
}

/**
 * Verify single-use SHA-256-hashed reset token and update password atomically.
 */
async function resetPassword({ token, newPassword }) {
  const tokenHash = hashResetToken(token);
  const now = new Date();

  const user = await prisma.user.findFirst({
    where: {
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { gt: now },
    },
  });

  if (!user) {
    throw new AppError('Password reset token is invalid or has expired.', 400);
  }

  if (user.isBlockedForever) {
    throw new AppError(
      'This account has been permanently blocked by an administrator.',
      403
    );
  }

  const storedHashBuf = Buffer.from(user.passwordResetTokenHash || '', 'utf8');
  const providedHashBuf = Buffer.from(tokenHash, 'utf8');
  if (
    storedHashBuf.length !== providedHashBuf.length ||
    !crypto.timingSafeEqual(storedHashBuf, providedHashBuf)
  ) {
    throw new AppError('Password reset token is invalid or has expired.', 400);
  }

  const newPasswordHash = await hashPassword(newPassword);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: newPasswordHash,
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
      refreshTokenHash: null,
      refreshTokenExpiresAt: null,
    },
  });

  return { message: 'Your password has been reset successfully. You can now sign in.' };
}

/**
 * Rotate an opaque 256-bit refresh token and issue a fresh JWT access token.
 */
async function rotateRefreshToken(rawRefreshToken) {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token required.', 401);
  }

  const incomingHash = hashOpaqueToken(rawRefreshToken);
  const now = new Date();
  const user = await prisma.user.findFirst({
    where: {
      refreshTokenHash: incomingHash,
      refreshTokenExpiresAt: { gt: now },
    },
    include: {
      donorProfile: true,
      ngoProfile: true,
      volunteerProfile: true,
    },
  });

  if (!user) {
    throw new AppError('Invalid or expired refresh token.', 401);
  }

  if (user.isBlockedForever) {
    throw new AppError('This account has been permanently blocked by an administrator.', 403);
  }

  if (!user.isActive) {
    throw new AppError('Account is deactivated. Please contact an administrator.', 403);
  }

  const storedBuf = Buffer.from(user.refreshTokenHash || '', 'utf8');
  const incomingBuf = Buffer.from(incomingHash, 'utf8');
  if (storedBuf.length !== incomingBuf.length || !crypto.timingSafeEqual(storedBuf, incomingBuf)) {
    throw new AppError('Invalid or expired refresh token.', 401);
  }

  const nextRefresh = generateRefreshTokenPair();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      refreshTokenHash: nextRefresh.hash,
      refreshTokenExpiresAt: nextRefresh.expiresAt,
    },
  });

  const token = signToken({ userId: user.id, role: user.role });
  return {
    user: sanitizeUser(user),
    token,
    refreshToken: nextRefresh.token,
  };
}

/**
 * Revoke stored refresh token hash on logout.
 */
async function revokeRefreshToken(rawRefreshToken) {
  if (!rawRefreshToken || !prisma.user.updateMany) return;
  const incomingHash = hashOpaqueToken(rawRefreshToken);
  await prisma.user.updateMany({
    where: { refreshTokenHash: incomingHash },
    data: { refreshTokenHash: null, refreshTokenExpiresAt: null },
  }).catch(() => {});
}

module.exports = {
  registerUser,
  loginUser,
  getProfile,
  updateProfile,
  requestPasswordReset,
  resetPassword,
  rotateRefreshToken,
  revokeRefreshToken,
};
