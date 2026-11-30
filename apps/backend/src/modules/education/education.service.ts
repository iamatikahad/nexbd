import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';

@Injectable()
export class EducationService {
  constructor(private readonly oracle: OracleService) {}

  private isAdmin(me: AuthUser) {
    return me.roles.includes('ADMIN') || me.roles.includes('SUPER_ADMIN');
  }

  // ---------- courses ----------
  async listCourses(q?: { category?: string; search?: string; mine?: boolean; enrolled?: boolean }, me?: AuthUser) {
    const clauses: string[] = [`c.deleted_at IS NULL`, `c.status = 'PUBLISHED'`];
    const binds: Record<string, unknown> = {};
    if (q?.category) { clauses.push(`UPPER(c.category) = UPPER(:cat)`); binds.cat = q.category; }
    if (q?.search) { clauses.push(`(UPPER(c.title) LIKE UPPER('%' || :s || '%') OR UPPER(c.description) LIKE UPPER('%' || :s || '%'))`); binds.s = q.search; }
    if (q?.mine && me) { clauses.push(`c.instructor_id = :ins`); binds.ins = me.id; }
    if (q?.enrolled && me) {
      clauses.push(`EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.user_id = :eu AND e.status = 'ENROLLED')`);
      binds.eu = me.id;
    }
    return this.oracle.query(
      `SELECT c.id, c.title, c.description, c.category, c.difficulty, c.price_bdt AS priceBdt,
              c.status, c.rating_avg AS ratingAvg, c.rating_count AS ratingCount,
              c.cover_media_id AS coverMediaId, c.created_at AS createdAt,
              u.display_name AS instructorName, u.username AS instructorUsername
       FROM courses c JOIN users u ON u.id = c.instructor_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY c.created_at DESC FETCH FIRST 100 ROWS ONLY`,
      binds,
    );
  }

  async getCourse(id: number, me?: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT c.*, u.display_name AS instructorName, u.username AS instructorUsername
       FROM courses c JOIN users u ON u.id = c.instructor_id
       WHERE c.id = :id AND c.deleted_at IS NULL`,
      { id },
    );
    const course = rows[0];
    if (!course) throw new NotFoundException('Course not found');
    const isOwner = me && Number((course as { instructor_id: number }).instructor_id) === me.id;
    const isAdmin = me && this.isAdmin(me);
    if ((course as { status: string }).status !== 'PUBLISHED' && !isOwner && !isAdmin) {
      throw new NotFoundException('Course not found');
    }
    const lessons = await this.oracle.query(
      `SELECT id, title, content, media_id AS mediaId, sort_order AS sortOrder,
              duration_min AS durationMin, created_at AS createdAt
       FROM course_lessons WHERE course_id = :id ORDER BY sort_order, id`,
      { id },
    );
    let enrollment: Record<string, unknown> | null = null;
    if (me) {
      const e = await this.oracle.query(
        `SELECT id, progress_pct AS progressPct, status, enrolled_at AS enrolledAt, completed_at AS completedAt
         FROM enrollments WHERE course_id = :cid AND user_id = :u`,
        { cid: id, u: me.id });
      enrollment = (e[0] as Record<string, unknown>) ?? null;
    }
    return { ...(course as Record<string, unknown>), lessons, enrollment };
  }

  async createCourse(me: AuthUser, dto: {
    title: string; description?: string; category?: string; difficulty?: string;
    priceBdt?: number; coverMediaId?: number; status?: string;
  }) {
    if (!dto.title?.trim()) throw new BadRequestException('title is required');
    const status = dto.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT';
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO courses (id, instructor_id, title, description, category, difficulty,
           price_bdt, cover_media_id, status, created_at)
         VALUES (courses_seq.NEXTVAL, :u, :t, :d, :cat, :diff, :price, :cover, :st, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, t: dto.title.trim().slice(0, 300), d: dto.description ?? null,
          cat: dto.category ?? null, diff: dto.difficulty ?? 'BEGINNER',
          price: dto.priceBdt ?? 0, cover: dto.coverMediaId ?? null, st: status,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, status };
  }

  async updateCourse(me: AuthUser, id: number, dto: Record<string, unknown>) {
    const rows = await this.oracle.query<{ instructor_id: number }>(
      `SELECT instructor_id FROM courses WHERE id = :id AND deleted_at IS NULL`, { id });
    const c = rows[0];
    if (!c) throw new NotFoundException('Course not found');
    if (Number(c.instructor_id) !== me.id && !this.isAdmin(me)) throw new ForbiddenException('Not your course');
    const sets: string[] = [];
    const binds: Record<string, unknown> = { id };
    const map: Record<string, string> = {
      title: 'title', description: 'description', category: 'category',
      difficulty: 'difficulty', priceBdt: 'price_bdt', coverMediaId: 'cover_media_id',
      status: 'status',
    };
    for (const [k, col] of Object.entries(map)) {
      if (dto[k] !== undefined) { sets.push(`${col} = :${col}`); binds[col] = dto[k]; }
    }
    if (dto.status !== undefined && !['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(String(dto.status))) {
      throw new BadRequestException('Invalid status');
    }
    if (!sets.length) return { id, updated: false };
    sets.push('updated_at = SYSTIMESTAMP');
    await this.oracle.execute(`UPDATE courses SET ${sets.join(', ')} WHERE id = :id`, binds);
    return { id, updated: true };
  }

  // ---------- lessons ----------
  async listLessons(courseId: number) {
    return this.oracle.query(
      `SELECT id, title, content, media_id AS mediaId, sort_order AS sortOrder,
              duration_min AS durationMin, created_at AS createdAt
       FROM course_lessons WHERE course_id = :id ORDER BY sort_order, id`,
      { id: courseId });
  }

  async addLesson(me: AuthUser, courseId: number, dto: {
    title: string; content?: string; mediaId?: number; sortOrder?: number; durationMin?: number;
  }) {
    await this.requireCourseOwner(me, courseId);
    if (!dto.title?.trim()) throw new BadRequestException('title is required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO course_lessons (id, course_id, title, content, media_id, sort_order, duration_min, created_at)
         VALUES (course_lessons_seq.NEXTVAL, :cid, :t, :c, :m, :so, :dm, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          cid: courseId, t: dto.title.trim().slice(0, 300), c: dto.content ?? null,
          m: dto.mediaId ?? null, so: dto.sortOrder ?? 0, dm: dto.durationMin ?? 0,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id };
  }

  async deleteLesson(me: AuthUser, lessonId: number) {
    const rows = await this.oracle.query<{ course_id: number }>(
      `SELECT course_id FROM course_lessons WHERE id = :id`, { id: lessonId });
    if (!rows[0]) throw new NotFoundException('Lesson not found');
    await this.requireCourseOwner(me, rows[0].course_id);
    await this.oracle.execute(`DELETE FROM course_lessons WHERE id = :id`, { id: lessonId });
    return { deleted: true };
  }

  private async requireCourseOwner(me: AuthUser, courseId: number) {
    const rows = await this.oracle.query<{ instructor_id: number }>(
      `SELECT instructor_id FROM courses WHERE id = :id AND deleted_at IS NULL`, { id: courseId });
    const c = rows[0];
    if (!c) throw new NotFoundException('Course not found');
    if (Number(c.instructor_id) !== me.id && !this.isAdmin(me)) throw new ForbiddenException('Not your course');
    return c;
  }

  // ---------- enrollments ----------
  async enroll(me: AuthUser, courseId: number) {
    const course = await this.oracle.query<{ id: number; price_bdt: number; instructor_id: number; status: string }>(
      `SELECT id, price_bdt, instructor_id, status FROM courses WHERE id = :id AND deleted_at IS NULL`, { id: courseId });
    const c = course[0];
    if (!c || c.status !== 'PUBLISHED') throw new NotFoundException('Course not found');
    if (Number(c.instructor_id) === me.id) throw new BadRequestException('Cannot enroll in your own course');
    const price = Number(c.price_bdt ?? 0);
    if (price > 0) {
      // Paid courses require wallet debit — Phase 2 billing; for now reject paid enrollment honestly.
      throw new BadRequestException('Paid courses are not yet purchasable — free courses only for now');
    }
    try {
      const id = await this.oracle.transaction(async (conn) => {
        const r = await conn.execute(
          `INSERT INTO enrollments (id, user_id, course_id, status, enrolled_at)
           VALUES (enrollments_seq.NEXTVAL, :u, :cid, 'ENROLLED', SYSTIMESTAMP)
           RETURNING id INTO :newId`,
          { u: me.id, cid: courseId, newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
        );
        return r.outBinds.newId as number;
      });
      return { id, status: 'ENROLLED' };
    } catch (e) {
      if ((e as { errorNum?: number }).errorNum === 1) return { status: 'ENROLLED', already: true };
      throw e;
    }
  }

  async myLearning(me: AuthUser) {
    return this.oracle.query(
      `SELECT e.id, e.course_id AS courseId, e.progress_pct AS progressPct, e.status,
              e.enrolled_at AS enrolledAt, e.completed_at AS completedAt,
              c.title, c.category, c.cover_media_id AS coverMediaId,
              u.display_name AS instructorName
       FROM enrollments e JOIN courses c ON c.id = e.course_id
       JOIN users u ON u.id = c.instructor_id
       WHERE e.user_id = :u ORDER BY e.enrolled_at DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id });
  }

  async updateProgress(me: AuthUser, enrollmentId: number, progressPct: number) {
    if (!Number.isFinite(progressPct) || progressPct < 0 || progressPct > 100) {
      throw new BadRequestException('progressPct must be 0-100');
    }
    const rows = await this.oracle.query<{ id: number; course_id: number; status: string }>(
      `SELECT id, course_id, status FROM enrollments WHERE id = :id AND user_id = :u`,
      { id: enrollmentId, u: me.id });
    const e = rows[0];
    if (!e) throw new NotFoundException('Enrollment not found');
    const completed = progressPct >= 100 ? 'COMPLETED' : e.status;
    await this.oracle.execute(
      `UPDATE enrollments SET progress_pct = :p, status = :s,
         completed_at = CASE WHEN :s = 'COMPLETED' AND completed_at IS NULL THEN SYSTIMESTAMP ELSE completed_at END
       WHERE id = :id`,
      { p: progressPct, s: completed, id: enrollmentId });
    // Auto-issue certificate on completion (course must have quizzes? keep simple: on 100%)
    if (completed === 'COMPLETED' && e.status !== 'COMPLETED') {
      await this.maybeIssueCertificate(me.id, e.course_id);
    }
    return { id: enrollmentId, progressPct, status: completed };
  }

  private async maybeIssueCertificate(userId: number, courseId: number) {
    const existing = await this.oracle.query<{ id: number }>(
      `SELECT id FROM certificates WHERE user_id = :u AND course_id = :c`, { u: userId, c: courseId });
    if (existing[0]) return;
    const course = await this.oracle.query<{ title: string }>(
      `SELECT title FROM courses WHERE id = :id`, { id: courseId });
    if (!course[0]) return;
    const code = `NEXBD-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1296).toString(36).toUpperCase()}`;
    await this.oracle.execute(
      `INSERT INTO certificates (id, user_id, course_id, code, title, issued_at)
       VALUES (certificates_seq.NEXTVAL, :u, :c, :code, :t, SYSTIMESTAMP)`,
      { u: userId, c: courseId, code, t: course[0].title });
  }

  async myCertificates(me: AuthUser) {
    return this.oracle.query(
      `SELECT id, course_id AS courseId, code, title, issued_at AS issuedAt
       FROM certificates WHERE user_id = :u ORDER BY issued_at DESC`,
      { u: me.id });
  }

  // ---------- quizzes ----------
  async listQuizzes(courseId?: number) {
    return this.oracle.query(
      `SELECT q.id, q.course_id AS courseId, q.title, q.description, q.pass_score AS passScore,
              q.time_limit_min AS timeLimitMin, q.status, c.title AS courseTitle
       FROM quizzes q LEFT JOIN courses c ON c.id = q.course_id
       WHERE q.status = 'PUBLISHED' AND (:cid IS NULL OR q.course_id = :cid)
       ORDER BY q.id DESC FETCH FIRST 100 ROWS ONLY`,
      { cid: courseId ?? null });
  }

  async getQuiz(id: number, me?: AuthUser) {
    const rows = await this.oracle.query(
      `SELECT id, course_id AS courseId, title, description, pass_score AS passScore,
              time_limit_min AS timeLimitMin, status FROM quizzes WHERE id = :id`,
      { id });
    if (!rows[0]) throw new NotFoundException('Quiz not found');
    const questions = await this.oracle.query(
      `SELECT id, question_text AS questionText, options, correct_index AS correctIndex, marks
       FROM quiz_questions WHERE quiz_id = :id ORDER BY id`,
      { id });
    // Never expose correct answers to students before submission
    const safeQuestions = me ? questions.map((q) => {
      const rest = { ...(q as Record<string, unknown>) };
      delete rest.correct_index;
      return rest;
    }) : questions;
    return { ...(rows[0] as Record<string, unknown>), questions: safeQuestions };
  }

  async createQuiz(me: AuthUser, dto: {
    courseId?: number; title: string; description?: string;
    passScore?: number; timeLimitMin?: number;
    questions?: { questionText: string; options: string[]; correctIndex: number; marks?: number }[];
  }) {
    if (dto.courseId) await this.requireCourseOwner(me, dto.courseId);
    else if (!this.isAdmin(me)) throw new ForbiddenException('Course owner or admin only');
    if (!dto.title?.trim()) throw new BadRequestException('title is required');
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO quizzes (id, course_id, title, description, pass_score, time_limit_min, status, created_at)
         VALUES (quizzes_seq.NEXTVAL, :cid, :t, :d, :ps, :tl, 'PUBLISHED', SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          cid: dto.courseId ?? null, t: dto.title.trim().slice(0, 300),
          d: dto.description ?? null, ps: dto.passScore ?? 60, tl: dto.timeLimitMin ?? null,
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      const quizId = r.outBinds.newId as number;
      for (const q of dto.questions ?? []) {
        if (!q.questionText || !Array.isArray(q.options) || q.options.length < 2) {
          throw new BadRequestException('Each question needs text and >=2 options');
        }
        await conn.execute(
          `INSERT INTO quiz_questions (id, quiz_id, question_text, options, correct_index, marks)
           VALUES (quiz_questions_seq.NEXTVAL, :qid, :qt, :opts, :ci, :marks)`,
          {
            qid: quizId, qt: q.questionText, opts: JSON.stringify(q.options),
            ci: q.correctIndex, marks: q.marks ?? 1,
          },
        );
      }
      return quizId;
    });
    return { id };
  }

  async submitAttempt(me: AuthUser, quizId: number, answers: number[]) {
    const quiz = await this.oracle.query<{ id: number; pass_score: number }>(
      `SELECT id, pass_score FROM quizzes WHERE id = :id AND status = 'PUBLISHED'`, { id: quizId });
    if (!quiz[0]) throw new NotFoundException('Quiz not found');
    const questions = await this.oracle.query<{ id: number; correct_index: number; marks: number }>(
      `SELECT id, correct_index, marks FROM quiz_questions WHERE quiz_id = :id ORDER BY id`,
      { id: quizId });
    if (!questions.length) throw new BadRequestException('Quiz has no questions');
    let score = 0;
    let total = 0;
    const detail = questions.map((q, i) => {
      const marks = Number(q.marks ?? 1);
      total += marks;
      const given = answers?.[i];
      const correct = given !== undefined && Number(given) === Number(q.correct_index);
      if (correct) score += marks;
      return { questionId: q.id, given: given ?? null, correct };
    });
    const pct = total > 0 ? (score / total) * 100 : 0;
    const passed = pct >= Number(quiz[0].pass_score) ? 1 : 0;
    const id = await this.oracle.transaction(async (conn) => {
      const r = await conn.execute(
        `INSERT INTO quiz_attempts (id, user_id, quiz_id, score, total, passed, answers, started_at, submitted_at)
         VALUES (quiz_attempts_seq.NEXTVAL, :u, :qid, :score, :total, :passed, :ans, SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING id INTO :newId`,
        {
          u: me.id, qid: quizId, score, total, passed,
          ans: JSON.stringify(detail),
          newId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        },
      );
      return r.outBinds.newId as number;
    });
    return { id, score, total, percent: Math.round(pct * 100) / 100, passed: !!passed };
  }

  async myAttempts(me: AuthUser, quizId?: number) {
    return this.oracle.query(
      `SELECT a.id, a.quiz_id AS quizId, a.score, a.total, a.passed,
              a.started_at AS startedAt, a.submitted_at AS submittedAt, q.title AS quizTitle
       FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id
       WHERE a.user_id = :u AND (:qid IS NULL OR a.quiz_id = :qid)
       ORDER BY a.submitted_at DESC FETCH FIRST 100 ROWS ONLY`,
      { u: me.id, qid: quizId ?? null });
  }
}
