import { useState } from 'react';

export default function EntityMedia({url,name,className='',imageClassName='',portrait=false}) {
  const [failedUrl,setFailedUrl] = useState(null);
  const showImage = Boolean(url && failedUrl !== url);
  return <span className={`entity-media ${portrait?'entity-media-portrait':''} ${className}`} aria-hidden="true">
    {showImage ? <img className={imageClassName} src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailedUrl(url)} /> : String(name||'?').slice(0,1)}
  </span>;
}
