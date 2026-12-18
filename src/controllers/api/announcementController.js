/** ApiAnnouncementController — anyone reads, admins write. */
const { Announcement } = require('../../models');
const policy = require('../../policies');
const { asyncHandler, NotFound } = require('../../middleware/errors');

/** GET /api/announcements — published ones; admins also get the drafts */
exports.index = asyncHandler(async (req, res) => {
  res.status(200).json(await Announcement.all({ includeDrafts: policy.isAdmin(req.user) }));
});

/** GET /api/announcements/:id */
exports.show = asyncHandler(async (req, res) => {
  const row = await Announcement.oneById(req.params.id);
  if (!row || (!row.is_published && !policy.isAdmin(req.user))) throw new NotFound(`announcement ${req.params.id} not found`);
  res.status(200).json(row);
});

/** POST /api/announcements — admin */
exports.store = asyncHandler(async (req, res) => {
  const row = await Announcement.create_(req.body);
  res.status(201).location(`/api/announcements/${row.id}`).json(row);
});

/** PATCH /api/announcements/:id — admin */
exports.patch = asyncHandler(async (req, res) => {
  const row = await Announcement.update_(req.params.id, req.body);
  if (!row) throw new NotFound(`announcement ${req.params.id} not found`);
  res.status(200).json(row);
});

/** DELETE /api/announcements/:id — admin */
exports.destroy = asyncHandler(async (req, res) => {
  const removed = await Announcement.delete_(req.params.id);
  if (!removed) throw new NotFound(`announcement ${req.params.id} not found`);
  res.status(204).send();
});
