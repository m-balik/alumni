/** The pages that are not a resource: home, about, and the personal dashboard. */
const { User, JobPosting, Announcement, Application } = require('../../models');
const { asyncHandler } = require('../../middleware/errors');

/** GET / */
exports.home = asyncHandler(async (req, res) => {
  const [counts, jobs, announcements] = await Promise.all([
    User.count_(),
    JobPosting.all({ open: true }),
    Announcement.all(),
  ]);
  res.render('home', {
    title: 'Alumni & career network',
    counts: { members: counts.total, alumni: counts.alumni, jobs: jobs.length },
    latestJobs: jobs.slice(0, 4),
    announcements: announcements.slice(0, 3),
  });
});

/** GET /about */
exports.about = (req, res) => {
  res.render('about', { title: 'About' });
};

/** GET /dashboard — everything that belongs to the logged-in user, on one page */
exports.dashboard = asyncHandler(async (req, res) => {
  const me = req.user;
  const [myJobs, myApplications] = await Promise.all([
    JobPosting.allForUser(me.id),
    Application.applicationsOf(me.id),
  ]);
  const applicantsByJob = await Promise.all(myJobs.map((job) => Application.applicantsOf(job.id)));
  const incoming = myJobs.map((job, i) => ({ job, applicants: applicantsByJob[i] }));
  res.render('dashboard', {
    title: 'Your NexGraduate',
    myJobs,
    myApplications,
    incoming,
    incomingCount: applicantsByJob.reduce((sum, list) => sum + list.length, 0),
  });
});
