const { DataTypes, Model, UniqueConstraintError, ForeignKeyConstraintError } = require('sequelize');
const { Conflict, NotFound, ValidationFailed, isForeignKeyError, isUniqueError } = require('../middleware/errors');
const rules = require('../validation/rules');

/**
 * Application — the join table of the many-to-many between users and job postings.
 * One row per (user, posting). UNIQUE (user_id, job_posting_id): nobody applies twice.
 */
const { STATUSES } = rules;

module.exports = (sequelize) => {
  class Application extends Model {
    /** who applied to this posting */
    static async applicantsOf(jobPostingId) {
      const id = Number(jobPostingId);
      if (!Number.isInteger(id)) return null;
      return Application.findAll({
        where: { job_posting_id: id },
        include: [{ association: 'applicant' }],
        order: [['id', 'ASC']],
      });
    }

    /** where this user applied */
    static async applicationsOf(userId) {
      const id = Number(userId);
      if (!Number.isInteger(id)) return null;
      return Application.findAll({
        where: { user_id: id },
        include: [{ association: 'posting', include: [{ association: 'owner' }] }],
        order: [['id', 'DESC']],
      });
    }

    static async findOne_(jobPostingId, userId) {
      if (!Number.isInteger(Number(jobPostingId)) || !Number.isInteger(Number(userId))) return null;
      return Application.findOne({
        where: { job_posting_id: Number(jobPostingId), user_id: Number(userId) },
      });
    }

    static async apply(jobPostingId, userId) {
      try {
        return await Application.create({
          job_posting_id: Number(jobPostingId),
          user_id: Number(userId),
          status: 'applied',
        });
      } catch (err) {
        // the database refuses the second time — the controller answers 409
        if (err instanceof UniqueConstraintError || isUniqueError(err)) {
          throw new Conflict('You have already applied to this posting');
        }
        if (err instanceof ForeignKeyConstraintError || isForeignKeyError(err)) {
          throw new NotFound('no such user or job posting');
        }
        throw err;
      }
    }

    static async setStatus(jobPostingId, userId, data = {}) {
      const fields = rules.applicationStatus(data);
      if (Object.keys(fields).length) throw new ValidationFailed(fields);
      const row = await Application.findOne_(jobPostingId, userId);
      if (!row) return null;
      await row.update({ status: data.status });
      return row;
    }

    static async withdraw(jobPostingId, userId) {
      const row = await Application.findOne_(jobPostingId, userId);
      if (!row) return false;
      await row.destroy();
      return true;
    }

    toJSON() {
      const v = { ...this.get() };
      return {
        id: v.id,
        userId: v.user_id,
        jobPostingId: v.job_posting_id,
        status: v.status,
        createdAt: v.createdAt,
        ...(v.applicant ? { applicant: v.applicant } : {}),
        ...(v.posting ? { posting: v.posting } : {}),
      };
    }
  }

  Application.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      user_id: { type: DataTypes.INTEGER, allowNull: false },
      job_posting_id: { type: DataTypes.INTEGER, allowNull: false },
      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'applied',
        validate: { isIn: [STATUSES] },
      },
    },
    {
      sequelize,
      modelName: 'application',
      tableName: 'applications',
      underscored: true,
      timestamps: true,
      indexes: [{ unique: true, fields: ['user_id', 'job_posting_id'] }],
    }
  );

  Application.STATUSES = STATUSES;
  return Application;
};
