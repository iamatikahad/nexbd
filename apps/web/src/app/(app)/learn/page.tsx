'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Badge, Empty, ErrorBox, Field, Modal, PageHeader, Spinner, Tabs, toast } from '@/components/ui';

interface Course { id: number; title: string; category: string; difficulty: string; pricebdt: number; instructorname: string; ratingavg: number }
interface Enroll { id: number; title: string; progresspct: number; status: string; completedat: string | null; instructorname: string }
interface Quiz { id: number; title: string; description: string; passscore: number; courseid: number }
interface QuizDetail extends Quiz { questions: { id: number; questiontext: string; options: string }[] }
interface Cert { id: number; title: string; certificateno: string; issuedat: string }

export default function LearnPage() {
  const [tab, setTab] = useState('Courses');
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrolls, setEnrolls] = useState<Enroll[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [certs, setCerts] = useState<Cert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<{ score: number; total: number; percent: number; passed: boolean } | null>(null);
  const [q, setQ] = useState('');

  function load() {
    setLoading(true); setError(null);
    Promise.all([
      apiFetch<Course[]>(`/edu/courses?limit=50${q ? `&search=${encodeURIComponent(q)}` : ''}`).then(setCourses),
      apiFetch<Enroll[]>('/edu/learning').then(setEnrolls).catch(() => setEnrolls([])),
      apiFetch<Quiz[]>('/edu/quizzes').then(setQuizzes).catch(() => setQuizzes([])),
      apiFetch<Cert[]>('/edu/certificates').then(setCerts).catch(() => setCerts([])),
    ]).catch(setError).finally(() => setLoading(false));
  }
  useEffect(load, [q]); // eslint-disable-line

  async function enroll(c: Course) {
    try { await apiFetch(`/edu/courses/${c.id}/enroll`, { method: 'POST', body: '{}' }); toast('Enrolled'); load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Enroll failed', 'err'); }
  }

  async function openQuiz(z: Quiz) {
    setResult(null); setAnswers([]);
    try {
      const data = await apiFetch<QuizDetail>(`/edu/quizzes/${z.id}`);
      setQuiz(data); setAnswers(new Array(data.questions?.length ?? 0).fill(-1));
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not load quiz', 'err'); }
  }

  async function submitQuiz() {
    if (!quiz) return;
    try {
      const res = await apiFetch<{ score: number; total: number; percent: number; passed: boolean }>(
        `/edu/quizzes/${quiz.id}/attempts`, { method: 'POST', body: JSON.stringify({ answers }) });
      setResult(res); load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Submit failed', 'err'); }
  }

  function opts(raw: string): string[] {
    try { const p = JSON.parse(raw); return Array.isArray(p) ? p.map(String) : []; } catch { return []; }
  }

  return (
    <div>
      <PageHeader title="Learn" sub="Courses, quizzes & certificates" />
      <Tabs tabs={[{id:'Courses',label:'Courses'},{id:'My Learning',label:'My Learning'},{id:'Quizzes',label:'Quizzes'},{id:'Certificates',label:'Certificates'}]} active={tab} onChange={setTab} />
      {loading ? <Spinner /> : error ? <ErrorBox error={error} /> : (
        <>
          {tab === 'Courses' && (
            <>
              <input className="input" placeholder="Search courses…" value={q} onChange={(e) => setQ(e.target.value)} style={{ margin: '12px 0', maxWidth: 360 }} />
              <div className="grid-2">
                {courses.map((c) => (
                  <div key={c.id} className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{c.title}</strong><Badge tone="ok">{c.pricebdt ? `৳${c.pricebdt}` : 'Free'}</Badge>
                    </div>
                    <div className="muted" style={{ fontSize: 13 }}>{c.category} · {c.difficulty} · by {c.instructorname}</div>
                    <button className="btn primary sm" style={{ marginTop: 8 }} onClick={() => enroll(c)}>Enroll</button>
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === 'My Learning' && (
            <div className="card" style={{ marginTop: 12 }}>
              {enrolls.length === 0 ? <Empty>No enrollments yet</Empty> : enrolls.map((e) => (
                <div key={e.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{e.title}</strong><Badge tone={e.status === 'COMPLETED' ? 'ok' : 'warn'}>{e.status}</Badge></div>
                  <div style={{ background: 'var(--border)', borderRadius: 4, height: 6, marginTop: 6 }}><div style={{ width: `${e.progresspct}%`, background: 'var(--accent)', height: '100%', borderRadius: 4 }} /></div>
                  <div className="muted" style={{ fontSize: 12 }}>{e.progresspct}% complete {e.completedat ? `· done ${new Date(e.completedat).toLocaleDateString()}` : ''}</div>
                </div>
              ))}
            </div>
          )}
          {tab === 'Quizzes' && (
            <div className="grid-2" style={{ marginTop: 12 }}>
              {quizzes.map((z) => (
                <div key={z.id} className="card">
                  <strong>{z.title}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>{z.description}</div>
                  <div className="muted" style={{ fontSize: 12 }}>Pass mark: {z.passscore}%</div>
                  <button className="btn sm" style={{ marginTop: 8 }} onClick={() => openQuiz(z)}>Take quiz</button>
                </div>
              ))}
            </div>
          )}
          {tab === 'Certificates' && (
            <div className="card" style={{ marginTop: 12 }}>
              {certs.length === 0 ? <Empty>No certificates yet</Empty> : certs.map((c) => (
                <div key={c.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <strong>{c.title}</strong><div className="muted" style={{ fontSize: 12 }}>{c.certificateno} · {c.issuedat ? new Date(c.issuedat).toLocaleDateString() : ''}</div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <Modal open={!!quiz} onClose={() => setQuiz(null)} title={quiz?.title ?? 'Quiz'} wide>
        {result ? (
          <div style={{ textAlign: 'center', padding: 20 }}>
            <div style={{ fontSize: 40 }}>{result.passed ? '🎓' : '📚'}</div>
            <h3>{result.passed ? 'Passed!' : 'Not passed'}</h3>
            <p className="muted">Score {result.score}/{result.total} ({result.percent}%)</p>
            <button className="btn primary" onClick={() => setQuiz(null)}>Close</button>
          </div>
        ) : quiz ? (
          <>
            {(quiz.questions ?? []).map((qst, i) => (
              <div key={qst.id} style={{ marginBottom: 16 }}>
                <div style={{ fontWeight: 600, marginBottom: 6 }}>{i + 1}. {qst.questiontext}</div>
                {opts(qst.options).map((opt, oi) => (
                  <label key={oi} style={{ display: 'block', padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 4, cursor: 'pointer' }}>
                    <input type="radio" name={`q${i}`} checked={answers[i] === oi} onChange={() => { const a = [...answers]; a[i] = oi; setAnswers(a); }} /> {opt}
                  </label>
                ))}
              </div>
            ))}
            <button className="btn primary" onClick={submitQuiz} disabled={answers.some((a) => a < 0)}>Submit ({answers.filter((a) => a >= 0).length}/{quiz.questions?.length ?? 0})</button>
          </>
        ) : null}
      </Modal>
    </div>
  );
}
