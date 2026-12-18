/**
 * The routing table — JSON side.
 * method + path -> [auth] -> [ownership] -> [validation] -> controller. No logic here.
 *
 * Order per route: requireUser (401) before ownership/role (403) before validate (400).
 * "Who may do what" in ddd.md is the source of every line below.
 */
const express = require('express');

const health = require('../controllers/api/healthController');
const auth = require('../controllers/api/authController');
const users = require('../controllers/api/userController');
const announcements = require('../controllers/api/announcementController');
const jobs = require('../controllers/api/jobPostingController');
const applications = require('../controllers/api/applicationController');
const admin = require('../controllers/api/adminController');

const { identifyApi, requireUser, requireRole, guestOrAdmin } = require('../middleware/auth');
const { selfOrAdmin } = require('../middleware/authorize');
const validate = require('../middleware/validate');
const limits = require('../middleware/rateLimits');
const rules = require('../validation/rules');

const router = express.Router();
const adminOnly = requireRole('admin');

router.use(identifyApi); // req.user from "Authorization: Bearer <token>", if any

/* health — public, used by CI and Render */
router.get('/health', health.health);

/* auth */
router.post('/login', limits.login, validate(rules.login), auth.login);
router.get('/me', requireUser, auth.me);
router.post('/verify-email', auth.verifyEmail);
router.post('/resend-verification', limits.mailLink, validate(rules.emailOnly), auth.resendVerification);
router.post('/forgot-password', limits.mailLink, validate(rules.emailOnly), auth.forgotPassword);
router.post('/reset-password', limits.mailLink, validate(rules.newPassword), auth.resetPassword);

/* users */
router.get('/users', requireUser, users.index);
router.post('/users', guestOrAdmin, limits.signup, validate(rules.user, { withPassword: true }), users.store);
router.get('/users/:id', requireUser, users.show);
router.put('/users/:id', requireUser, selfOrAdmin(), validate(rules.user), users.replace);
router.patch('/users/:id', requireUser, selfOrAdmin(), validate(rules.user, { partial: true }), users.patch);
router.delete('/users/:id', requireUser, adminOnly, users.destroy);

/* nested: the jobs of this user — the URL says whose posting it is */
router.get('/users/:id/jobs', jobs.indexForUser);
router.post('/users/:id/jobs', requireUser, selfOrAdmin('id', 'you may only post jobs as yourself'), validate(rules.jobPosting), jobs.storeForUser);
router.get('/users/:id/applications', requireUser, selfOrAdmin('id', 'you may only see your own applications'), applications.byUser);

/* job postings */
router.get('/jobs', jobs.index);
router.get('/jobs/:id', jobs.show);
router.patch('/jobs/:id', requireUser, jobs.authorizeManage, validate(rules.jobPosting, { partial: true }), jobs.patch);
router.delete('/jobs/:id', requireUser, jobs.authorizeManage, jobs.destroy);

/* applications: the many-to-many */
router.get('/jobs/:id/applications', requireUser, applications.applicants);
router.post('/jobs/:id/applications', requireUser, applications.apply);
router.patch('/jobs/:id/applications/:userId', requireUser, applications.authorizeReview, validate(rules.applicationStatus), applications.setStatus);
router.delete('/jobs/:id/applications/:userId', requireUser, applications.withdraw);

/* announcements */
router.get('/announcements', announcements.index);
router.get('/announcements/:id', announcements.show);
router.post('/announcements', requireUser, adminOnly, validate(rules.announcement), announcements.store);
router.patch('/announcements/:id', requireUser, adminOnly, validate(rules.announcement, { partial: true }), announcements.patch);
router.delete('/announcements/:id', requireUser, adminOnly, announcements.destroy);

/* admin tools */
router.post('/admin/test-email', requireUser, adminOnly, admin.testEmail);

module.exports = router;
