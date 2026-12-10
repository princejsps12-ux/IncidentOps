import { z } from 'zod'
import { states, severities, Fault } from './lifecycle.js'
export const id = z
  .string()
  .regex(/^[a-f0-9]{24}$/i)
  .toLowerCase()
const str = (min, max) => z.string().trim().min(min).max(max)
const version = z.number().int().positive()
const fields = {
  title: str(5, 120),
  description: str(10, 4000),
  severity: z.enum(severities),
  serviceId: id,
  assigneeId: id.nullable().optional(),
}
export const create = z.strictObject({
  ...fields,
  reportKey: z.uuid().toLowerCase(),
})
export const edit = z
  .strictObject(fields)
  .partial()
  .extend({ expectedVersion: version })
export const advance = z.strictObject({
  expectedVersion: version,
  to: z.enum(states),
  note: str(1, 1000).optional(),
})
export const catalog = z.strictObject({
  name: str(1, 80),
  description: str(0, 500).optional(),
  key: str(2, 16)
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9-]+$/),
})
export const rename = catalog
  .omit({ key: true })
  .partial()
  .extend({ expectedVersion: version })
export const passwordPolicy = z.string().min(16).max(256)
export const credentials = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  password: passwordPolicy,
})
export const paging = z.strictObject({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
})
export const queue = paging.extend({
  q: str(0, 80)
    .regex(/^[\p{L}\p{N} ]*$/u)
    .optional(),
  status: z.enum(states).optional(),
  severity: z.enum(severities).optional(),
  serviceId: id.optional(),
  assigneeId: z.union([id, z.literal('unassigned')]).optional(),
  sort: z.enum(['updated_desc', 'severity_asc']).default('updated_desc'),
})
export function parse(schema, value, status = 422) {
  const result = schema.safeParse(value)
  if (result.success) return result.data
  const e = new Fault(status, 'INVALID_INPUT')
  e.fields = Object.fromEntries(
    result.error.issues.map((i) => [
      i.path.join('.') || 'request',
      'Invalid value',
    ]),
  )
  throw e
}
