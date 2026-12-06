import React, { useEffect, useState } from 'react';
import { getSignedFileUrl, type PrivateBucket } from '@/services/storageService';

interface SignedImageProps {
  bucket: PrivateBucket;
  storagePath: string;
  alt: string;
  style?: React.CSSProperties;
  className?: string;
}

export const SignedImage: React.FC<SignedImageProps> = ({
  bucket,
  storagePath,
  alt,
  style,
  className,
}) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    getSignedFileUrl(bucket, storagePath, 3600)
      .then((signed) => {
        if (mounted) setUrl(signed);
      })
      .catch(() => {
        if (mounted) setUrl(null);
      });
    return () => {
      mounted = false;
    };
  }, [bucket, storagePath]);

  if (!url) {
    return (
      <div
        className={className}
        style={{
          background: 'var(--acj-light-gray)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--acj-graphite-muted)',
          fontSize: 12,
          ...style,
        }}
      >
        Cargando imagen...
      </div>
    );
  }

  return <img src={url} alt={alt} style={style} className={className} />;
};
