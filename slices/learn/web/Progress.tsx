export const Progress = ({ done, of }: { done: number; of: number }) => (
  <div className="learn-progress" aria-hidden="true">
    <i style={{ scale: `${done / of} 1` }} />
  </div>
);
