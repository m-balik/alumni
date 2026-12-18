/**
 * Who may do what — the permission matrix of ddd.md as functions.
 * Every controller asks here; hiding a button in a view is never the check.
 * The views use the same functions, so the button and the rule cannot disagree.
 */
const isAdmin = (actor) => Boolean(actor && actor.role === 'admin');
const isSelf = (actor, userId) => Boolean(actor && Number(userId) === actor.id);

module.exports = {
  isAdmin,
  isSelf,

  /** PATCH/PUT /users/:id, see own applications */
  canEditUser: (actor, userId) => isAdmin(actor) || isSelf(actor, userId),
  /** DELETE /users/:id */
  canDeleteUser: (actor) => isAdmin(actor),
  /** role changes: admins only, and never their own role (the last admin must not lock everyone out) */
  canChangeRole: (actor, userId) => isAdmin(actor) && !isSelf(actor, userId),

  /** POST /users/:id/jobs — post as yourself, or an admin for anyone */
  canPostJobFor: (actor, userId) => isAdmin(actor) || isSelf(actor, userId),
  /** PATCH / DELETE /jobs/:id */
  canManageJob: (actor, job) => isAdmin(actor) || Boolean(actor && job && job.user_id === actor.id),

  /** POST /jobs/:id/applications — only a graduate, as themselves, not to their own open posting */
  canApply: (actor, job) => Boolean(actor && job && actor.role === 'graduate' && job.user_id !== actor.id && job.is_open),
  /** DELETE /jobs/:id/applications/:userId */
  canWithdraw: (actor, userId) => isAdmin(actor) || isSelf(actor, userId),
  /** custom row: the owner of a posting sees its applicants and moves their status */
  canReviewApplicants: (actor, job) => isAdmin(actor) || Boolean(actor && job && job.user_id === actor.id),

  /** announcements are written by admins */
  canManageAnnouncements: (actor) => isAdmin(actor),
};
