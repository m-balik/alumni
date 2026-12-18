const { DataTypes, Model } = require('sequelize');
const { ValidationFailed } = require('../middleware/errors');
const rules = require('../validation/rules');

/** Announcement — news from the admins to every graduate. */
module.exports = (sequelize) => {
  class Announcement extends Model {
    static async all({ includeDrafts = false } = {}) {
      return Announcement.findAll({
        where: includeDrafts ? {} : { is_published: true },
        order: [['id', 'DESC']],
      });
    }

    static async oneById(id) {
      const numericId = Number(id);
      if (!Number.isInteger(numericId)) return null;
      return Announcement.findByPk(numericId);
    }

    static async create_(data = {}) {
      const fields = rules.announcement(data);
      if (Object.keys(fields).length) throw new ValidationFailed(fields);
      return Announcement.create(Announcement.pick_(data));
    }

    static async update_(id, data = {}) {
      const row = await Announcement.oneById(id);
      if (!row) return null;
      const fields = rules.announcement(data, { partial: true });
      if (Object.keys(fields).length) throw new ValidationFailed(fields);
      await row.update(Announcement.pick_(data));
      return row;
    }

    static async delete_(id) {
      const row = await Announcement.oneById(id);
      if (!row) return false;
      await row.destroy();
      return true;
    }

    static pick_(data = {}) {
      const out = {};
      if (data.title !== undefined) out.title = String(data.title).trim();
      if (data.body !== undefined) out.body = String(data.body).trim();
      const published = data.isPublished ?? data.is_published;
      if (published !== undefined) out.is_published = [true, 'true', 'on', '1', 1].includes(published);
      return out;
    }

    toJSON() {
      const v = { ...this.get() };
      return {
        id: v.id,
        title: v.title,
        body: v.body,
        isPublished: v.is_published,
        createdAt: v.createdAt,
      };
    }
  }

  Announcement.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      title: { type: DataTypes.STRING(160), allowNull: false },
      body: { type: DataTypes.TEXT, allowNull: false },
      is_published: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    },
    {
      sequelize,
      modelName: 'announcement',
      tableName: 'announcements',
      underscored: true,
      timestamps: true,
    }
  );

  return Announcement;
};
