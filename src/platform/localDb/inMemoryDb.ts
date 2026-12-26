import { ILocalDb } from './index';

export class InMemoryDatabase implements ILocalDb {
  private tables = new Map<string, Record<string, any>[]>();
  private autoIncrements = new Map<string, number>();

  reset() {
    this.tables.clear();
    this.autoIncrements.clear();
  }

  async init(): Promise<void> {
    // In-memory db is immediately ready
  }

  async closeAsync(): Promise<void> {
    this.reset();
  }

  async execAsync(source: string): Promise<void> {
    const statements = source
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);

    for (const stmt of statements) {
      await this.runAsync(stmt);
    }
  }

  async runAsync(
    sql: string,
    params: unknown[] = [],
  ): Promise<{ lastInsertRowId: number; changes: number }> {
    const trimmed = sql.trim();
    const upper = trimmed.toUpperCase();

    if (upper.startsWith('CREATE TABLE')) {
      const match = trimmed.match(
        /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_]+)/i,
      );
      if (match) {
        const tableName = match[1];
        if (!this.tables.has(tableName)) {
          this.tables.set(tableName, []);
          this.autoIncrements.set(tableName, 0);
        }
      }
      return { lastInsertRowId: 0, changes: 0 };
    }

    if (upper.startsWith('INSERT')) {
      const isReplace = upper.startsWith('INSERT OR REPLACE');
      const withColsMatch = trimmed.match(
        /INSERT(?:\s+OR\s+REPLACE)?\s+INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i,
      );
      let tableName = '';
      let cols: string[] = [];
      let rawValues = '';

      if (withColsMatch) {
        tableName = withColsMatch[1];
        cols = withColsMatch[2]
          .split(',')
          .map((c) => c.trim().replace(/[`"]/g, ''));
        rawValues = withColsMatch[3];
      } else {
        const noColsMatch = trimmed.match(
          /INSERT(?:\s+OR\s+REPLACE)?\s+INTO\s+([a-zA-Z0-9_]+)\s*VALUES\s*\(([^)]+)\)/i,
        );
        if (noColsMatch) {
          tableName = noColsMatch[1];
          rawValues = noColsMatch[2];
          cols = ['id'];
        } else {
          return { lastInsertRowId: 0, changes: 0 };
        }
      }

      let rows = this.tables.get(tableName);
      if (!rows) {
        rows = [];
        this.tables.set(tableName, rows);
      }

      const nextAutoId = (this.autoIncrements.get(tableName) || 0) + 1;
      this.autoIncrements.set(tableName, nextAutoId);

      const valuesList = rawValues.split(',').map((v) => {
        const val = v.trim().replace(/^['"]|['"]$/g, '');
        const num = Number(val);
        return isNaN(num) ? val : num;
      });

      const row: Record<string, any> = {};
      let paramIdx = 0;
      for (let i = 0; i < cols.length; i++) {
        const col = cols[i];
        const valToken = valuesList[i];
        if (valToken === '?') {
          row[col] = params[paramIdx++];
        } else if (typeof valToken === 'string' && valToken.toUpperCase() === 'NULL') {
          row[col] = null;
        } else {
          row[col] = valToken;
        }
      }

      // Check primary key / unique column (like 'id' or 'date')
      if (isReplace) {
        const pkCol = cols.includes('id')
          ? 'id'
          : cols.includes('date')
            ? 'date'
            : cols.includes('key')
              ? 'key'
              : null;
        if (pkCol && row[pkCol] !== undefined) {
          const existingIdx = rows.findIndex((r) => r[pkCol] === row[pkCol]);
          if (existingIdx !== -1) {
            rows[existingIdx] = { ...rows[existingIdx], ...row };
            return {
              lastInsertRowId:
                typeof row.id === 'number' ? row.id : nextAutoId,
              changes: 1,
            };
          }
        }
      }

      if (row.id === undefined && !cols.includes('id')) {
        row.id = nextAutoId;
      }

      rows.push(row);
      return {
        lastInsertRowId:
          typeof row.id === 'number' ? row.id : nextAutoId,
        changes: 1,
      };
    }

    if (upper.startsWith('UPDATE')) {
      const match = trimmed.match(
        /UPDATE\s+([a-zA-Z0-9_]+)\s+SET\s+(.+?)(?:\s+WHERE\s+(.+))?$/i,
      );
      if (!match) return { lastInsertRowId: 0, changes: 0 };

      const tableName = match[1];
      const setClause = match[2];
      const whereClause = match[3];

      const rows = this.tables.get(tableName) || [];
      const setAssignments = setClause.split(',').map((s) => s.trim());

      let paramIdx = 0;
      const updates: Record<string, any> = {};
      for (const assign of setAssignments) {
        const parts = assign
          .split('=')
          .map((p) => p.trim().replace(/[`"]/g, ''));
        const col = parts[0];
        const expr = parts[1];
        if (expr === '?') {
          updates[col] = params[paramIdx++];
        } else if (expr.toLowerCase().includes(`${col.toLowerCase()} + 1`)) {
          updates[col] = (curr: any) => (Number(curr) || 0) + 1;
        } else {
          updates[col] = expr.replace(/['"]/g, '');
        }
      }

      let changes = 0;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (this.matchesWhere(row, whereClause, params.slice(paramIdx))) {
          const applied: Record<string, any> = {};
          for (const [k, v] of Object.entries(updates)) {
            applied[k] = typeof v === 'function' ? v(row[k]) : v;
          }
          rows[i] = { ...row, ...applied };
          changes++;
        }
      }

      return { lastInsertRowId: 0, changes };
    }

    if (upper.startsWith('DELETE')) {
      const match = trimmed.match(
        /DELETE\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+(.+))?$/i,
      );
      if (!match) return { lastInsertRowId: 0, changes: 0 };

      const tableName = match[1];
      const whereClause = match[2];

      const rows = this.tables.get(tableName) || [];
      const initialLen = rows.length;
      const filtered = whereClause
        ? rows.filter((r) => !this.matchesWhere(r, whereClause, params))
        : [];

      this.tables.set(tableName, filtered);
      return { lastInsertRowId: 0, changes: initialLen - filtered.length };
    }

    return { lastInsertRowId: 0, changes: 0 };
  }

  async getAllAsync<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const trimmed = sql.trim();
    const match = trimmed.match(
      /SELECT\s+(.+?)\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+(.+?))?(?:\s+ORDER\s+BY\s+(.+?))?(?:\s+LIMIT\s+(.+?))?$/i,
    );
    if (!match) return [];

    const tableName = match[2];
    const whereClause = match[3];
    const orderByClause = match[4];
    const limitClause = match[5];

    let rows = [...(this.tables.get(tableName) || [])];

    if (whereClause) {
      rows = rows.filter((r) => this.matchesWhere(r, whereClause, params));
    }

    if (orderByClause) {
      const orderParts = orderByClause.trim().split(/\s+/);
      const orderCol = orderParts[0].replace(/[`"]/g, '');
      const isDesc = orderParts[1]?.toUpperCase() === 'DESC';

      rows.sort((a, b) => {
        const va = a[orderCol];
        const vb = b[orderCol];
        if (va < vb) return isDesc ? 1 : -1;
        if (va > vb) return isDesc ? -1 : 1;
        return 0;
      });
    }

    if (limitClause) {
      const limitVal = parseInt(limitClause.trim(), 10);
      if (!isNaN(limitVal)) {
        rows = rows.slice(0, limitVal);
      }
    }

    return rows as T[];
  }

  async getFirstAsync<T>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T | null> {
    const rows = await this.getAllAsync<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  private matchesWhere(
    row: Record<string, any>,
    whereClause?: string,
    params: unknown[] = [],
  ): boolean {
    if (!whereClause) return true;

    // Support simple condition `col = ?` or `col1 = ? AND col2 = ?`
    const conditions = whereClause.split(/\s+AND\s+/i);
    let paramIdx = 0;

    for (const cond of conditions) {
      const parts = cond.trim().split(/\s*=\s*/);
      if (parts.length === 2) {
        const col = parts[0].replace(/[`"]/g, '').trim();
        const expectedVal =
          parts[1].trim() === '?'
            ? params[paramIdx++]
            : parts[1].replace(/['"]/g, '');
        const rowVal = row[col];
        if (typeof expectedVal === 'boolean') {
          if (rowVal !== expectedVal && rowVal !== (expectedVal ? 1 : 0))
            return false;
        } else if (String(rowVal) !== String(expectedVal)) {
          return false;
        }
      }
    }

    return true;
  }
}
