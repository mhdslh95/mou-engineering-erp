export function csvCell(v:unknown){let text=String(v??'');if(/^[=+\-@\t\r]/.test(text))text=`'${text}`;return`"${text.replace(/"/g,'""')}"`;}
