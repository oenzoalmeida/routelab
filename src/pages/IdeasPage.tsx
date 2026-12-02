import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { fetchNames, pickName } from '../lib/names';
import { useAuth } from '../context/AuthContext';
import type { Idea, IdeaStage } from '../lib/types';
import { canMoveIdea, IDEA_STAGES } from '../lib/utils';
import { Alert, Button, Card, Input, Spinner, Textarea } from '../components/ui';
import { usePageTitle } from '../hooks/usePageTitle';

export default function IdeasPage() {
  usePageTitle('Ideias');
  const { profile, role } = useAuth();
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data, error } = await supabase
      .from('ideas')
      .select('id, title, description, author_id, stage, created_at, author:profiles!ideas_author_id_fkey(display_name)')
      .order('created_at', { ascending: false });
    if (error) setError(error.message);
    const list = (data as unknown as Idea[]) ?? [];
    const names = await fetchNames(list.map((i) => i.author_id));
    setIdeas(data ? list.map((i) => ({ ...i, author: pickName(i.author, i.author_id, names) as Idea['author'] })) : (data as unknown as Idea[]));
  }

  useEffect(() => { void load(); }, []);

  async function createIdea(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBusy(true); setError(null);
    const { error: insertError } = await supabase
      .from('ideas')
      .insert({ title, description, author_id: profile.id });
    if (insertError) setError(insertError.message);
    else { setTitle(''); setDescription(''); await load(); }
    setBusy(false);
  }

  async function move(idea: Idea, stage: IdeaStage) {
    const { error: rpcError } = await supabase.rpc('move_idea', { p_idea_id: idea.id, p_stage: stage });
    setError(rpcError?.message ?? null);
    await load();
  }

  if (!ideas) return error ? <Alert kind="error">{error}</Alert> : <Spinner />;

  const isOrganizer = role === 'organizador' || role === 'admin';

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Ideias da comunidade</h1>
      <p className="mb-6 text-sm text-ink/60">
        Proponha iniciativas e acompanhe a evolução no quadro Kanban.
      </p>

      <Card className="mb-6">
        <h2 className="mb-3 font-semibold">Nova ideia</h2>
        <form onSubmit={createIdea} className="space-y-3">
          <Input placeholder="Título" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} />
          <Textarea placeholder="Descreva sua ideia…" rows={3} value={description}
            onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
          {error && <Alert kind="error">{error}</Alert>}
          <Button type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Enviar ideia'}</Button>
        </form>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {IDEA_STAGES.map(({ key, label }) => (
          <div key={key} className="rounded-2xl border border-white/10 bg-black/20 p-3">
            <h3 className="mb-3 px-1 text-sm font-semibold uppercase tracking-wide text-accent">{label}</h3>
            <div className="space-y-2">
              {ideas.filter((i) => i.stage === key).map((idea) => (
                <Card key={idea.id} className="p-3">
                  <p className="font-medium leading-snug">{idea.title}</p>
                  <p className="mt-1 text-xs text-ink/60 line-clamp-3">{idea.description}</p>
                  <p className="mt-2 text-[11px] text-ink/40">por {idea.author?.display_name ?? '—'}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {IDEA_STAGES.filter((s) => s.key !== idea.stage)
                      .filter((s) => canMoveIdea(role ?? 'participante', idea.author_id === profile?.id, s.key))
                      .map((s) => (
                        <button
                          key={s.key}
                          onClick={() => void move(idea, s.key)}
                          className="rounded-md border border-accent/30 px-2 py-0.5 text-[11px] text-accent hover:bg-accent/10"
                        >
                          → {s.label}
                        </button>
                      ))}
                  </div>
                </Card>
              ))}
              {ideas.filter((i) => i.stage === key).length === 0 && (
                <p className="px-1 text-xs text-ink/30">Vazio</p>
              )}
            </div>
          </div>
        ))}
      </div>
      {isOrganizer && (
        <p className="mt-4 text-xs text-ink/40">
          Como organizador/admin você pode mover ideias entre etapas; cada movimentação é auditada.
        </p>
      )}
    </div>
  );
}
