// Worker aus einer Datei erben die Netzsperre der Seite nicht, Worker aus einer blob-Adresse schon.
// Darum startet die App jeden Worker nur ueber diese Huelle.
export function sichererWorker(url) {
  const b = URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL(url, location.href).href)};`], { type: 'text/javascript' }));
  return new Worker(b, { type: 'module' });
}
