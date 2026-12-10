// Run with mongosh against a fresh, disposable reviewrs replica set.
// This database fixture tests MongoDB behavior without an application server.
const check = (condition, message) => {
  if (!condition) throw new Error(message)
}
const databaseName = 'incidentops_design_review'
const fixture = db.getSiblingDB(databaseName)
check(db.hello().setName === 'reviewrs' && db.hello().isWritablePrimary, 'Expected the reviewrs primary')
check(fixture.getCollectionNames().length === 0, 'Expected an empty review database')
fixture.createCollection('incidents')
fixture.createCollection('incidentEvents')
fixture.incidentEvents.createIndex({ incidentId: 1, version: 1 }, { unique: true })

const incidentId = ObjectId()
const actorId = ObjectId()
const start = ISODate('2026-12-10T08:00:00Z')
const recovery = ISODate('2026-12-10T08:40:00Z')
fixture.incidents.insertMany([
  { _id: incidentId, version: 4, status: 'monitoring', severityRank: 2, createdAt: start, resolvedAt: null },
  { status: 'resolved', createdAt: start, resolvedAt: ISODate('2026-12-10T08:20:00Z') },
])
fixture.incidentEvents.insertOne({ incidentId, version: 4, kind: 'transitioned' })

const winner = db.getMongo().startSession()
const stale = db.getMongo().startSession()
const options = { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } }
const first = winner.getDatabase(databaseName)
const second = stale.getDatabase(databaseName)
const filter = { _id: incidentId, version: 4 }
const event = {
  incidentId, version: 5, kind: 'transitioned', actorId, at: recovery,
  changes: { status: { before: 'monitoring', after: 'resolved' } }, note: 'Queue drained',
}
function resolveInsideTransaction() {
  const result = first.incidents.updateOne(filter, {
    $inc: { version: 1 }, $set: { status: 'resolved', updatedAt: recovery, resolvedAt: recovery },
  })
  check(result.modifiedCount === 1, 'Expected a version-4 update')
  first.incidentEvents.insertOne({ ...event })
}

try {
  winner.startTransaction(options)
  resolveInsideTransaction()
  let duplicateCode
  try {
    first.incidentEvents.insertOne({ ...event })
  } catch (error) {
    duplicateCode = error.code
  }
  winner.abortTransaction()
  check(duplicateCode === 11000, 'Expected a duplicate event rejection')
  check(fixture.incidents.findOne(filter).resolvedAt === null, 'Aborted incident changed')
  check(fixture.incidentEvents.countDocuments({ incidentId }) === 1, 'Aborted event persisted')
  print('PASS forced event failure rolled back both collections')

  stale.startTransaction(options)
  check(second.incidents.findOne(filter).status === 'monitoring', 'Expected a revision-4 snapshot')
  winner.startTransaction(options)
  resolveInsideTransaction()
  winner.commitTransaction()
  let conflictCode
  try {
    second.incidents.updateOne(filter, { $set: { title: 'Stale edit' } })
  } catch (error) {
    conflictCode = error.code
  }
  stale.abortTransaction()
  check(conflictCode === 112, 'Expected a MongoDB write conflict on the stale snapshot')
  stale.startTransaction(options)
  check(second.incidents.findOne(filter) === null, 'Stale version matched on retry')
  check(second.incidents.findOne({ _id: incidentId }).version === 5, 'Retry missed committed version')
  stale.abortTransaction()

  const record = fixture.incidents.findOne({ _id: incidentId })
  const entry = fixture.incidentEvents.findOne({ incidentId, version: 5 })
  check(record.status === 'resolved' && record.title === undefined, 'Resolution or stale edit mismatch')
  check(fixture.incidentEvents.countDocuments({ incidentId }) === 2, 'Expected one additional event')
  check(+record.resolvedAt === +entry.at && +record.updatedAt === +entry.at, 'Commit times differ')
  check(entry.actorId.equals(actorId) && entry.note === 'Queue drained', 'Recovery evidence mismatch')
  print('PASS resolution and event committed once, stale snapshot conflicted, retry observed revision 5')

  const [summary] = fixture.incidents.aggregate([
    { $match: { status: 'resolved' } },
    { $group: { _id: null, count: { $sum: 1 }, meanMinutes: {
      $avg: { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 60000] },
    } } },
  ]).toArray()
  check(summary.count === 2 && summary.meanMinutes === 30, 'Expected a 30-minute mean across two records')
  check(fixture.incidents.countDocuments({ status: { $ne: 'resolved' } }) === 0, 'Expected zero active')
  print('PASS dashboard fixture: active 0, resolved 2, mean 30 minutes from 20 and 40')
} finally {
  winner.endSession()
  stale.endSession()
}
