/**
 * Physical Notebook Tasks (Checkboxes) & Habit Tracking Repository
 * Persists daily checklist items (`local_tasks`) and habit definitions (`local_habits`)
 * in local SQLite (`tapaday.db`), computing habit streaks & weekly completion rates.
 */

import { format, parseISO, differenceInCalendarDays, subDays } from 'date-fns';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';

export interface LocalTask {
  id: string;
  memory_date: string; // YYYY-MM-DD
  title: string;
  is_completed: boolean;
  habit_key: string | null;
  order_index: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LocalHabit {
  id: string;
  habit_key: string;
  label: string;
  target_per_week: number;
  created_at: string;
}

export interface HabitStatSummary {
  habitKey: string;
  label: string;
  totalTasks: number;
  completedCount: number;
  completionRate: number; // 0..100
  currentStreak: number;
  targetPerWeek: number;
  recentActivity: {
    date: string;
    taskCount: number;
    completedCount: number;
  }[];
}

export const DEFAULT_HABIT_TAGS: { key: string; label: string }[] = [
  { key: 'read', label: 'Read' },
  { key: 'walk', label: 'Walk' },
  { key: 'water', label: 'Water' },
  { key: 'meditate', label: 'Meditate' },
  { key: 'journal', label: 'Journal' },
];

export class TaskRepository {
  constructor(private db: ILocalDb = localDb) {}

  private mapTaskRow(row: any): LocalTask {
    return {
      id: row.id,
      memory_date: row.memory_date,
      title: row.title,
      is_completed: Boolean(row.is_completed),
      habit_key: row.habit_key ?? null,
      order_index: Number(row.order_index) || 0,
      completed_at: row.completed_at ?? null,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  async restoreTask(task: LocalTask): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_tasks (id, memory_date, title, is_completed, habit_key, order_index, completed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        task.id,
        task.memory_date,
        task.title,
        task.is_completed ? 1 : 0,
        task.habit_key,
        task.order_index,
        task.completed_at,
        task.created_at,
        task.updated_at,
      ],
    );
  }

  async restoreHabit(habit: LocalHabit): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_habits (id, habit_key, label, target_per_week, created_at) VALUES (?, ?, ?, ?, ?)`,
      [habit.id, habit.habit_key, habit.label, habit.target_per_week, habit.created_at],
    );
  }

  async getTasksByDate(date: string): Promise<LocalTask[]> {
    const rows = await this.db.getAllAsync<any>(
      `SELECT * FROM local_tasks WHERE memory_date = ? ORDER BY order_index ASC`,
      [date],
    );
    return rows.map((r) => this.mapTaskRow(r));
  }

  async getAllTasks(): Promise<LocalTask[]> {
    const rows = await this.db.getAllAsync<any>(
      `SELECT * FROM local_tasks ORDER BY memory_date DESC`,
    );
    return rows.map((r) => this.mapTaskRow(r));
  }

  async createTask(input: {
    date: string;
    title: string;
    habitKey?: string | null;
    orderIndex?: number;
  }): Promise<LocalTask> {
    const now = new Date().toISOString();
    const id = crypto.generateUUID();
    const normalizedHabitKey = input.habitKey?.trim().toLowerCase() || null;

    if (normalizedHabitKey) {
      await this.ensureHabit(normalizedHabitKey);
    }

    const task: LocalTask = {
      id,
      memory_date: input.date,
      title: input.title.trim(),
      is_completed: false,
      habit_key: normalizedHabitKey,
      order_index: input.orderIndex ?? 0,
      completed_at: null,
      created_at: now,
      updated_at: now,
    };

    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_tasks (id, memory_date, title, is_completed, habit_key, order_index, completed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        task.id,
        task.memory_date,
        task.title,
        0,
        task.habit_key,
        task.order_index,
        null,
        task.created_at,
        task.updated_at,
      ],
    );

    return task;
  }

  async toggleTask(id: string): Promise<LocalTask | null> {
    const row = await this.db.getFirstAsync<any>(
      `SELECT * FROM local_tasks WHERE id = ?`,
      [id],
    );
    if (!row) return null;

    const existing = this.mapTaskRow(row);
    const nextCompleted = !existing.is_completed;
    const now = new Date().toISOString();
    const completedAt = nextCompleted ? now : null;

    await this.db.runAsync(
      `UPDATE local_tasks SET is_completed = ?, completed_at = ?, updated_at = ? WHERE id = ?`,
      [nextCompleted ? 1 : 0, completedAt, now, id],
    );

    return {
      ...existing,
      is_completed: nextCompleted,
      completed_at: completedAt,
      updated_at: now,
    };
  }

  async deleteTask(id: string): Promise<void> {
    await this.db.runAsync(`DELETE FROM local_tasks WHERE id = ?`, [id]);
  }

  async ensureHabit(habitKey: string, label?: string): Promise<void> {
    const key = habitKey.trim().toLowerCase();
    if (!key) return;
    const preset = DEFAULT_HABIT_TAGS.find((h) => h.key === key);
    const resolvedLabel =
      label?.trim() ||
      preset?.label ||
      key.charAt(0).toUpperCase() + key.slice(1);

    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_habits (id, habit_key, label, target_per_week, created_at) VALUES (?, ?, ?, ?, ?)`,
      [`habit_${key}`, key, resolvedLabel, 7, new Date().toISOString()],
    );
  }

  async getAllHabits(): Promise<LocalHabit[]> {
    const rows = await this.db.getAllAsync<any>(
      `SELECT * FROM local_habits ORDER BY created_at ASC`,
    );
    return rows.map((r) => ({
      id: r.id,
      habit_key: r.habit_key,
      label: r.label,
      target_per_week: Number(r.target_per_week) || 7,
      created_at: r.created_at,
    }));
  }

  async getHabitStats(now: Date = new Date()): Promise<HabitStatSummary[]> {
    const [tasks, habits] = await Promise.all([
      this.getAllTasks(),
      this.getAllHabits(),
    ]);

    const habitMetaMap = new Map<string, LocalHabit>();
    for (const h of habits) habitMetaMap.set(h.habit_key, h);

    const grouped = new Map<string, LocalTask[]>();
    for (const t of tasks) {
      if (!t.habit_key) continue;
      const list = grouped.get(t.habit_key);
      if (list) list.push(t);
      else grouped.set(t.habit_key, [t]);
    }

    const todayStr = format(now, 'yyyy-MM-dd');
    const results: HabitStatSummary[] = [];

    for (const [habitKey, habitTasks] of grouped.entries()) {
      const completedDates = Array.from(
        new Set(habitTasks.filter((t) => t.is_completed).map((t) => t.memory_date)),
      ).sort((a, b) => b.localeCompare(a));

      let currentStreak = 0;
      if (completedDates.length > 0) {
        const diffFromToday = differenceInCalendarDays(
          parseISO(todayStr),
          parseISO(completedDates[0]),
        );
        if (diffFromToday <= 1) {
          currentStreak = 1;
          for (let i = 1; i < completedDates.length; i++) {
            const gap = differenceInCalendarDays(
              parseISO(completedDates[i - 1]),
              parseISO(completedDates[i]),
            );
            if (gap === 1) currentStreak++;
            else break;
          }
        }
      }

      const completedCount = habitTasks.filter((t) => t.is_completed).length;
      const totalTasks = habitTasks.length;
      const recentActivity = Array.from({ length: 7 }, (_, index) => {
        const date = format(subDays(now, 6 - index), 'yyyy-MM-dd');
        const dayTasks = habitTasks.filter((task) => task.memory_date === date);
        return {
          date,
          taskCount: dayTasks.length,
          completedCount: dayTasks.filter((task) => task.is_completed).length,
        };
      });
      const meta = habitMetaMap.get(habitKey);
      const preset = DEFAULT_HABIT_TAGS.find((d) => d.key === habitKey);

      results.push({
        habitKey,
        label: meta?.label || preset?.label || habitKey,
        totalTasks,
        completedCount,
        completionRate:
          totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0,
        currentStreak,
        targetPerWeek: meta?.target_per_week || 7,
        recentActivity,
      });
    }

    return results.sort((a, b) => b.completedCount - a.completedCount);
  }
}

export const taskRepository = new TaskRepository();
