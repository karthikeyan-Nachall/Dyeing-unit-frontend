export default function LoadingSpinner({ size = 'md' }: { size?: 'sm' | 'md' | number }) {
  const isCustom = typeof size === 'number';
  const customStyle = isCustom ? { width: `${size}px`, height: `${size}px`, borderWidth: '2px' } : {};
  
  return (
    <div className="spinner-container">
      <div 
        className={`spinner${size === 'sm' ? ' spinner-sm' : ''}`} 
        style={customStyle}
      />
    </div>
  );
}
