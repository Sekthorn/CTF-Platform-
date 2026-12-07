const token = location.hash.slice(1) || sessionStorage.getItem('lab-session');
if (token) sessionStorage.setItem('lab-session', token);
history.replaceState(null, '', location.pathname);
const result = document.getElementById('result');
const button = document.getElementById('inspect');
async function inspect() {
  button.disabled = true;
  try {
    const response = await fetch('/api/v1/health', {
      credentials: 'omit',
      headers: { Authorization: 'Bearer ' + token },
    });
    if (response.status === 404) sessionStorage.removeItem('lab-session');
    result.textContent = response.ok
      ? 'Health response received. Inspect X-Foundations-Trace in the response headers.'
      : 'Session unavailable. Reopen the instance from your challenge workspace.';
  } catch {
    result.textContent = 'Could not reach the lab. Try again.';
  } finally {
    button.disabled = false;
  }
}
button.addEventListener('click', inspect);
inspect();
