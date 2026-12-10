import mongoose from 'mongoose'
import { states } from './lifecycle.js'
const { Schema } = mongoose
const ref = (model, required = true) => ({
  type: Schema.Types.ObjectId,
  ref: model,
  required,
})
const revision = {
  type: Number,
  min: 1,
  validate: Number.isSafeInteger,
  required: true,
}
function model(name, fields, indexes = []) {
  const schema = new Schema(fields, { versionKey: false, strict: 'throw' })
  for (const [keys, options] of indexes) schema.index(keys, options)
  return mongoose.model(name, schema)
}
export const User = model('User', {
  displayName: { type: String, required: true },
  email: { type: String, unique: true, required: true },
  role: { type: String, enum: ['admin', 'engineer'], required: true },
  passwordHash: { type: String, required: true, select: false },
})
export const Service = model('Service', {
  key: { type: String, unique: true, required: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  version: { ...revision, default: 1 },
})
export const Incident = model(
  'Incident',
  {
    reporterId: ref('User'),
    assigneeId: {
      ...ref('User', false),
      default: null,
      required: function () {
        return this.status !== 'open'
      },
    },
    serviceId: ref('Service'),
    reportKey: { type: String, required: true },
    fingerprint: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    severityRank: {
      type: Number,
      min: 1,
      max: 4,
      validate: Number.isInteger,
      required: true,
    },
    status: { type: String, enum: states, required: true },
    version: revision,
    createdAt: { type: Date, required: true },
    updatedAt: {
      type: Date,
      required: true,
      validate: function (v) {
        return v >= this.createdAt
      },
    },
    resolvedAt: {
      type: Date,
      default: null,
      required: function () {
        return this.status === 'resolved'
      },
      validate: function (v) {
        return this.status === 'resolved'
          ? v >= this.createdAt && +v === +this.updatedAt
          : v === null
      },
    },
  },
  [
    [{ reporterId: 1, reportKey: 1 }, { unique: true }],
    [{ title: 'text', description: 'text' }],
    [{ updatedAt: -1, _id: -1 }],
    [{ status: 1, updatedAt: -1, _id: -1 }],
  ],
)
export const Event = model(
  'IncidentEvent',
  {
    incidentId: ref('Incident'),
    actorId: ref('User'),
    kind: {
      type: String,
      enum: ['created', 'edited', 'transitioned'],
      required: true,
    },
    version: revision,
    at: { type: Date, required: true },
    changes: {
      type: Schema.Types.Mixed,
      required: true,
      validate: (v) =>
        typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 1000,
      required: function () {
        return (
          this.kind === 'transitioned' &&
          ['identified', 'monitoring', 'resolved'].includes(
            this.changes?.status?.after,
          )
        )
      },
    },
  },
  [[{ incidentId: 1, version: 1 }, { unique: true }]],
)
export const localUri =
  'mongodb://127.0.0.1:27187/incidentops?replicaSet=incidentops'
export async function connect(uri = localUri, options = {}) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, ...options })
  if (!(await mongoose.connection.db.admin().command({ hello: 1 })).setName)
    throw Error('Replica set required')
  await Promise.all([
    User.init(),
    Service.init(),
    Incident.init(),
    Event.init(),
  ])
}
