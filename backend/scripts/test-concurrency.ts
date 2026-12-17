import crypto from 'crypto';

const API_URL = process.env.API_URL || 'http://localhost:3000/api/v1';

async function runConcurrencyTest() {
  console.log('1. Logging in as customer...');
  const loginRes = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'budi@bookslot.id', password: 'Password123!' }),
  });
  if (!loginRes.ok) {
    throw new Error(`Login failed: ${loginRes.status} ${await loginRes.text()}`);
  }
  const { token } = (await loginRes.json()) as { token: string };

  // Tomorrow at 19:00-20:00 WIB
  const tomorrow = new Date(Date.now() + 86400000);
  const yyyy = tomorrow.getUTCFullYear();
  const mm = String(tomorrow.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(tomorrow.getUTCDate()).padStart(2, '0');
  const startTime = new Date(`${yyyy}-${mm}-${dd}T12:00:00.000Z`).toISOString(); // 19:00 WIB
  const endTime = new Date(`${yyyy}-${mm}-${dd}T13:00:00.000Z`).toISOString(); // 20:00 WIB
  const resourceId = 'aaaa1111-1111-1111-1111-111111111111';

  console.log(`2. Firing 20 simultaneous lock requests for ${startTime}...`);
  const requests = Array.from({ length: 20 }, () =>
    fetch(`${API_URL}/bookings/lock`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        resource_id: resourceId,
        start_time: startTime,
        end_time: endTime,
      }),
    })
  );

  const responses = await Promise.all(requests);
  const statuses = responses.map((r) => r.status);
  const createdCount = statuses.filter((s) => s === 201).length;
  const conflictCount = statuses.filter((s) => s === 409).length;

  console.log(`Results: 201 Created = ${createdCount}, 409 Conflict = ${conflictCount}`);
  if (createdCount === 1 && conflictCount === 19) {
    console.log('PASS: Exactly 1 succeeded and 19 received 409 SLOT_UNAVAILABLE!');
  } else {
    console.error('FAIL: Unexpected status distribution:', statuses);
    process.exit(1);
  }
}

runConcurrencyTest().catch((err) => {
  console.error(err);
  process.exit(1);
});
