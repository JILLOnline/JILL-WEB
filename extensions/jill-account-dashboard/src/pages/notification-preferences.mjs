const boundedIds=ids=>Array.isArray(ids)
  ? [...new Set(ids.filter(id=>typeof id==='string'&&id.length>0&&id.length<=220))].slice(-400)
  : [];

export function notificationPreferences(saved){
  const cleared=boundedIds(saved?.cleared);
  const clearedSet=new Set(cleared);
  return {read:boundedIds(saved?.read).filter(id=>!clearedSet.has(id)),cleared};
}

export function updateNotificationPreferences(previous,ids,clear=false){
  return notificationPreferences({
    read:clear?previous.read:[...previous.read,...ids],
    cleared:clear?[...previous.cleared,...ids]:previous.cleared,
  });
}
