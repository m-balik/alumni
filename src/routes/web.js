/**
 * The routing table — HTML side.
 * Same models and rules as the API, different controllers, different views.
 * Guests who open a members-only page are sent to /login and brought back afterwards.
 */
const express = require('express');

const home = require('../controllers/pages/homeController');
const auth = require('../controllers/pages/authController');
const users = require('../controllers/pages/userController');
const jobs = require('../controllers/pages/jobController');
const announcements = require('../controllers/pages/announcementController');
const admin = require('../controllers/pages/adminController');

const { requireUser, requireRole } = require('../middleware/auth');
const limits = require('../middleware/rateLimits');

const router = express.Router();
const adminOnly = [requireUser, requireRole('admin')];

/* public */
router.get('/', home.home);
router.get('/about', home.about);

/* auth */
router.get('/login', auth.loginForm);
router.post('/login', limits.login, auth.login);
router.post('/logout', auth.logout);
router.get('/register', auth.registerForm);
router.post('/register', limits.signup, auth.register);
router.get('/verify-email', auth.verifyEmail);
router.get('/resend-verification', auth.resendForm);
router.post('/resend-verification', limits.mailLink, auth.resend);
router.get('/forgot-password', auth.forgotForm);
router.post('/forgot-password', limits.mailLink, auth.forgot);
router.get('/reset-password', auth.resetForm);
router.post('/reset-password', limits.mailLink, auth.reset);

/* the logged-in user's own page */
router.get('/dashboard', requireUser, home.dashboard);

/* members — /users/new must come before /users/:id */
router.get('/users', requireUser, users.index);
router.get('/users/new', adminOnly, users.createForm);
router.post('/users', adminOnly, users.store);
router.get('/users/:id', requireUser, users.show);
router.get('/users/:id/edit', requireUser, users.editForm);
router.patch('/users/:id', requireUser, users.update);
router.delete('/users/:id', adminOnly, users.destroy);
router.post('/users/:id/jobs', requireUser, users.storeJob);

/* job postings */
router.get('/jobs', jobs.index);
router.get('/jobs/:id', jobs.show);
router.get('/jobs/:id/edit', requireUser, jobs.editForm);
router.patch('/jobs/:id', requireUser, jobs.update);
router.delete('/jobs/:id', requireUser, jobs.destroy);
router.post('/jobs/:id/apply', requireUser, jobs.apply);
router.patch('/jobs/:id/applications/:userId', requireUser, jobs.setStatus);
router.delete('/jobs/:id/applications/:userId', requireUser, jobs.withdraw);

/* announcements */
router.get('/announcements', announcements.index);
router.get('/announcements/new', adminOnly, announcements.createForm);
router.post('/announcements', adminOnly, announcements.store);
router.get('/announcements/:id/edit', adminOnly, announcements.editForm);
router.patch('/announcements/:id', adminOnly, announcements.update);
router.delete('/announcements/:id', adminOnly, announcements.destroy);

/* admin panel */
router.get('/admin', adminOnly, admin.index);
router.post('/admin/test-email', adminOnly, admin.testEmail);
router.patch('/admin/users/:id/role', adminOnly, admin.setRole);

module.exports = router;
