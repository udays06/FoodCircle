/**
 * Remove sensitive fields (passwordHash, reset tokens) from a user record
 * before sending it in an API response.
 *
 * @param {object} user
 * @returns {object|null}
 */
function sanitizeUser(user) {
  if (!user) return null;

  const {
    passwordHash,
    passwordResetTokenHash,
    passwordResetExpiresAt,
    ...safeUser
  } = user;
  return safeUser;
}

module.exports = {
  sanitizeUser,
};
