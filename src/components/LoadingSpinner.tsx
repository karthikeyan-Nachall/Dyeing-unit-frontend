export default function LoadingSpinner({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <div className="spinner-container">
      <div className={`spinner${size === 'sm' ? ' spinner-sm' : ''}`} />
    </div>
  );
}
