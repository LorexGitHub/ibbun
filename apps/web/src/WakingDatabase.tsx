import { useEffect, useState } from "react";

export const WAKING_DELAY_MS = 1500;

export const WakingDatabase = () => {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), WAKING_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return (
    <div className="waking" role="status">
      <div className="waking-cards" aria-hidden="true">
        <span className="grab-back" />
        <span className="grab-back" />
        <span className="grab-back" />
      </div>
      <h1>Just 10 seconds.</h1>
      <p>The showcase database is loading...</p>
      <p>
        ibbun is fully serverless on AWS: Lambda answers each request, Aurora Serverless v2 keeps the data and pauses
        when nobody is studying, and S3 and CloudFront serve the app. This first visit is waking the database up.
      </p>
    </div>
  );
};
