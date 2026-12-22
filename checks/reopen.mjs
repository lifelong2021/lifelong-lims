// Exit 0 reopens the desktop, 1 starts it, 2 avoids an unrelated or stalled listener.
try {
  const response = await fetch('http://127.0.0.1:43127/api/practice', {
    redirect: 'error', signal: AbortSignal.timeout(4000)
  });
  if (!response.ok || (await response.json()).practice !== true) throw Error();
  console.log('Lifelong LIMS is already running. Reopening it with the current login.');
} catch (error) {
  if (error.cause?.code === 'ECONNREFUSED') process.exitCode = 1;
  else {
    console.error('Port 43127 is busy or LIMS is still starting. Try again shortly.');
    process.exitCode = 2;
  }
}
