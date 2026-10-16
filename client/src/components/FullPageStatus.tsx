import { Wordmark } from './Wordmark';

export function FullPageStatus({ label }: { label: string }) {
  return (
    <div className="min-h-dvh px-4 py-5 sm:px-8">
      <Wordmark />
      <p className="label-mono mt-24 text-center" role="status">
        {label}…
      </p>
    </div>
  );
}
