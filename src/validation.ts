import { z } from 'zod';
import { categories, units } from './shopping';

const number = z.number().finite();
const name = z.string().min(1);
const date = z.string().refine(value => Number.isFinite(Date.parse(value)));
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const record = { id: name, at: date };
const ingredient = z.object({ name, quantity: number.nonnegative(), unit: name, category: name });
const product = z.object({ name, unit: z.enum(units), category: z.enum(categories), amount: number.nonnegative(), id: name });
const shoppingItem = product.extend({
  bought: z.boolean().optional(), stocked: z.boolean().optional(), manual: z.boolean().optional(),
  adjusted: z.boolean().optional(), required: z.boolean().optional(), price: number.nonnegative().optional(),
});
const schemas: Record<string, z.ZodType> = {
  theme: z.enum(['light', 'dark', 'system']),
  waterReference: number.nonnegative(),
  water: z.array(z.object({ ...record, ml: number.positive() })),
  weight: z.array(z.object({ ...record, kg: number.positive(), waist: number.positive().optional() })),
  plan: z.array(z.object({ id: name, date: day, slot: name, recipeId: name, servings: number.positive() })),
  recipes: z.array(z.object({ id: name, name, slot: name, minutes: number.nonnegative(), method: name, difficulty: name, instructions: z.string(), ingredients: z.array(ingredient), tags: z.array(z.string()) })),
  recipeFavorites: z.array(name),
  snackFavorites: z.array(name),
  diary: z.array(z.looseObject({ ...record, name, slot: name, notes: z.string().optional(), photo: z.string().regex(/^data:image\/(jpeg|png|webp);base64,/).optional(), hunger: number.optional(), satiety: number.optional(), energy: number.optional() })),
  routine: z.array(z.looseObject({ id: name, name, time, kind: z.enum(['meal','water','sleep','other']), days: z.array(z.number().int().min(0).max(6)), optional: z.boolean().optional(), enabled: z.boolean() })),
  routineStatus: z.array(z.object({ id: name, date: day, activityId: name, status: z.enum(['done','ignored','snoozed']), until: date.optional() })),
  habits: z.array(z.object({ id: name, name })),
  habitChecks: z.record(day, z.array(name)),
  profile: z.looseObject({ name:z.string().optional(), age:number.optional(), height:number.positive().optional(), initialWeight:number.positive().optional(), foodPreferences:z.string().optional(), medication:z.string().optional(), dose:z.string().optional(), treatmentWeeks:number.optional(), wake:time.optional(), sleep:time.optional() }),
  pantry: z.array(product.extend({
    purchased: day, expires: z.union([day, z.literal('')]), low: number.nonnegative().optional(),
    favorite: z.boolean().optional(), recurring: z.boolean().optional(), packageSize: number.positive().optional(),
  })),
  shoppingActiveList: name,
  shoppingLists: z.array(z.object({
    id: name, name: z.string(), start: day, days: z.union([z.literal(7), z.literal(15), z.literal(30)]),
    people: number.int().min(1).max(100), budget: number.nonnegative(), store: z.string(), url: z.string(),
    brands: z.string(), criterion: z.enum(['preço', 'custo-benefício']), substitutions: z.boolean(),
    items: z.array(shoppingItem), basis: z.array(z.tuple([name, number.positive(), z.enum(units)])).optional(),
    excluded: z.array(name).optional(),
  })),
  habitMotivation: z.boolean(),
  notificationPrefs: z.looseObject({ enabled:z.boolean(), quietEnabled:z.boolean(), start:time, end:time }),
  'medication-reminders': z.array(z.object({ id:name, label:name, at:date })),
  wellness: z.array(z.object({ ...record, mood:z.string().optional(), energy:number.optional(), hunger:number.optional(), satiety:number.optional(), symptoms:z.array(z.string()).optional(), notes:z.string().optional() })),
  medication: z.array(z.object({ ...record, name, dose:name, site:z.string().optional(), symptoms:z.array(z.string()).optional(), appetite:z.string().optional(), energy:number.optional(), notes:z.string().optional() })),
  sleep: z.array(z.looseObject({ ...record, start:name, end:name, hours:number.nonnegative() })),
};

export function validateBackup(input: string): Record<string, unknown> {
  if (input.length > 30_000_000) throw new Error('O backup deve ter até 30 MB.');
  const parsed = z.object({ app: z.literal('meu-ritmo'), version: z.literal(1), data: z.record(z.string(), z.unknown()) }).safeParse(JSON.parse(input));
  if (!parsed.success) throw new Error('Arquivo de backup inválido.');
  const result: Record<string, unknown> = Object.create(null);
  for (const [key, value] of Object.entries(parsed.data.data)) {
    const schema = Object.hasOwn(schemas, key) ? schemas[key] : undefined;
    if (!schema) throw new Error('O backup contém dados que esta versão não reconhece.');
    const validated = schema.safeParse(value);
    if (!validated.success) throw new Error(`Dados inválidos no backup (${key}).`);
    result[key] = validated.data;
  }
  return result;
}
