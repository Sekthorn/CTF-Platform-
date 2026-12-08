export function templateReviewPage(line: string | undefined, repair: string | undefined, flag: string) {
  let feedback = '';
  if (line === '3' && repair === 'binding') {
    feedback = `<p role="status">Correct. Load a fixed template and bind the name as data. Submit your flag in the workspace.</p><code>${flag}</code>`;
  } else if (line !== undefined || repair !== undefined) {
    feedback = '<p role="status">Try again. Follow the customer name to the point where the renderer chooses its template source.</p>';
  }
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Email template review</title>
<style>body{font:1rem/1.6 system-ui;margin:3rem auto;padding:0 1rem;max-width:46rem;color:#17273e}pre{background:#f2f5fa;padding:1rem;overflow:auto}label{display:block;margin:1rem 0}select,button{font:inherit;max-width:100%}code{overflow-wrap:anywhere}</style>
<main><h1>Email template review</h1><p>A notification service uses the following pseudocode.
Identify the line that treats customer data as part of the template source, then select a repair.</p>
<pre>1  name = customer.display_name
2  message = "Welcome, " + name
3  template = compile_template(message)
4  deliver(template.render())</pre>
<form method="get">
<label>Unsafe line <select name="line" required><option value="">Choose a line</option><option>1</option><option>2</option><option>3</option><option>4</option></select></label>
<label>Repair <select name="repair" required><option value="">Choose a repair</option><option value="length">Limit the name to 40 characters</option>
<option value="binding">Load a fixed template and pass the name as a variable</option><option value="trim">Trim whitespace before delivery</option></select></label>
<button>Check review</button></form>${feedback}</main></html>`;
}
