import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="page">
      <div className="container container-form">
        <div className="card stack stack-4">
          <p className="overline">404</p>
          <h1>Страница не найдена</h1>
          <p className="lead">Возможно, ссылка устарела или пакет был удалён.</p>
          <Link href="/dashboard" className="btn btn-primary">
            В кабинет
          </Link>
        </div>
      </div>
    </main>
  );
}
