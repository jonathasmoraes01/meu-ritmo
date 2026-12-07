export interface Ingredient {
  name: string;
  quantity: number;
  unit: string;
  category: string;
}
export interface Recipe {
  id: string;
  name: string;
  slot: string;
  minutes: number;
  method: string;
  difficulty: string;
  instructions: string;
  ingredients: Ingredient[];
  tags: string[];
}
export interface PlanEntry {
  id: string;
  date: string;
  slot: string;
  recipeId: string;
  servings: number;
}
export interface DiaryEntry {
  id: string;
  at: string;
  name: string;
  slot: string;
  notes?: string;
  photo?: string;
  hunger?: number;
  satiety?: number;
  energy?: number;
}
export interface WaterEntry { id: string; at: string; ml: number }
export interface WeightEntry { id: string; at: string; kg: number; waist?: number }
export interface Activity {
  id: string;
  name: string;
  time: string;
  kind: 'meal' | 'water' | 'sleep' | 'other';
  days: number[];
  optional?: boolean;
  enabled: boolean;
}
export interface Habit { id: string; name: string }
export interface Profile {
  name?: string;
  age?: number;
  height?: number;
  initialWeight?: number;
  foodPreferences?: string;
  medication?: string;
  dose?: string;
  treatmentWeeks?: number;
  wake?: string;
  sleep?: string;
}
export interface RoutineStatus {
  id: string;
  date: string;
  activityId: string;
  status: 'done' | 'ignored' | 'snoozed';
  until?: string;
}
export function dayKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
export function sameDay(at: string, day: string) {
  return dayKey(new Date(at)) === day;
}
