import { Link } from 'react-router-dom';
import { Button, Card } from '../components/ui';
import { usePageTitle } from '../hooks/usePageTitle';

export default function NotFoundPage() {
  usePageTitle('Página não encontrada');
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <Card>
        <div className="text-5xl">🛸</div>
        <h1 className="mt-4 text-2xl font-bold">Página não encontrada</h1>
        <p className="mt-2 text-sm text-ink/60">
          O endereço acessado não existe ou foi movido.
        </p>
        <div className="mt-6">
          <Link to="/eventos">
            <Button>Voltar para os eventos</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
