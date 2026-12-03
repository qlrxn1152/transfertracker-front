const rumorStages = new Set(['INTEREST','NEGOTIATING','BID_SUBMITTED','AGREEMENT','HERE_WE_GO']);

export function homeNewsStatus(post) {
  if (['GENERAL_NEWS','MANAGER_CHANGE'].includes(post?.newsType)) return {type:'general',label:'기자 소식'};
  const stages = (Array.isArray(post?.transferContexts) && post.transferContexts.length ? post.transferContexts : [post?.transferPreview]).map(item => item?.stage).filter(Boolean);
  if (stages.length && stages.every(stage => stage === 'OFFICIAL')) return {type:'official',label:'이적 확정'};
  if (stages.length && stages.every(stage => rumorStages.has(stage))) return {type:'rumor',label:'이적 루머'};
  return {type:'general',label:stages.length ? '이적 관련' : '기자 소식'};
}

export function homeFeed(posts, filter = 'all') {
  const seen = new Set();
  return [...(posts || [])].filter(Boolean).sort((a,b) => (Date.parse(b.postCreatedAt) || 0) - (Date.parse(a.postCreatedAt) || 0)).filter(post => {
    const id = post.postId ?? post.id;
    if (id != null && seen.has(String(id))) return false;
    if (id != null) seen.add(String(id));
    return filter === 'all' || homeNewsStatus(post).type === filter;
  });
}
