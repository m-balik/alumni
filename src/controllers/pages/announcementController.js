/** AnnouncementController (pages) — everyone reads, admins write. */
const { Announcement } = require('../../models');
const policy = require('../../policies');
const { asyncHandler } = require('../../middleware/errors');
const { formErrors, seeOther } = require('./helpers');

/** GET /announcements */
exports.index = asyncHandler(async (req, res) => {
  const canManage = policy.canManageAnnouncements(req.user);
  const announcements = await Announcement.all({ includeDrafts: canManage });
  res.render('announcements/index', { title: 'News', announcements, canManage });
});

/** GET /announcements/new */
exports.createForm = (req, res) => {
  res.render('announcements/form', { title: 'New announcement', announcement: null, values: { isPublished: true }, errors: {} });
};

/** POST /announcements */
exports.store = asyncHandler(async (req, res) => {
  const data = { ...req.body, isPublished: req.body.isPublished === 'true' };
  try {
    await Announcement.create_(data);
  } catch (err) {
    const errors = formErrors(err);
    if (!errors) throw err;
    return res.status(err.status).render('announcements/form', { title: 'New announcement', announcement: null, values: data, errors });
  }
  req.flash('success', 'Announcement published.');
  return seeOther(res, '/announcements');
});

/** GET /announcements/:id/edit */
exports.editForm = asyncHandler(async (req, res, next) => {
  const announcement = await Announcement.oneById(req.params.id);
  if (!announcement) return next();
  res.render('announcements/form', { title: 'Edit announcement', announcement, values: announcement.toJSON(), errors: {} });
});

/** PATCH /announcements/:id */
exports.update = asyncHandler(async (req, res, next) => {
  const announcement = await Announcement.oneById(req.params.id);
  if (!announcement) return next();
  const data = { ...req.body, isPublished: req.body.isPublished === 'true' };
  try {
    await Announcement.update_(announcement.id, data);
  } catch (err) {
    const errors = formErrors(err);
    if (!errors) throw err;
    return res.status(err.status).render('announcements/form', { title: 'Edit announcement', announcement, values: data, errors });
  }
  req.flash('success', 'Announcement saved.');
  return seeOther(res, '/announcements');
});

/** DELETE /announcements/:id */
exports.destroy = asyncHandler(async (req, res, next) => {
  const removed = await Announcement.delete_(req.params.id);
  if (!removed) return next();
  req.flash('success', 'Announcement deleted.');
  return seeOther(res, '/announcements');
});
