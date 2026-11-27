import dns from 'node:dns';
dns.setDefaultResultOrder('ipv4first');
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://yokxobybxdhmqijnipyx.supabase.co';
const SUPABASE_KEY = 'sb_publishable_eFb_J4TDzQqY6UTjUsX5og_UKrcJqa3';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const TARGET_LIB_ID = '00000000-0000-0000-0000-000000000001';

async function runMigration() {
  console.log('=== STARTING COMPREHENSIVE CRUD & CONFLICT MIGRATION ===\n');

  // 1. MIGRATE EXPENSES FROM JSON TO NATIVE TABLE
  console.log('1. Migrating expenses from sys-expenses-target-library...');
  const { data: sysLib } = await supabase
    .from('libraries')
    .select('*')
    .eq('slug', 'sys-expenses-target-library')
    .maybeSingle();

  if (sysLib && sysLib.address) {
    try {
      const expensesList = JSON.parse(sysLib.address);
      console.log(`Found ${expensesList.length} expenses in sys-expenses JSON.`);
      for (const item of expensesList) {
        // Generate valid UUID if item.id is not a UUID
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.id);
        const expenseId = isUuid ? item.id : crypto.randomUUID();

        const insertPayload = {
          id: expenseId,
          clinic_slug: 'target-library',
          title: item.title,
          category: item.category || 'misc',
          amount: Number(item.amount || 0),
          payment_mode: item.payment_mode || 'cash',
          date: item.expense_date || new Date().toISOString().split('T')[0],
          created_at: item.created_at || new Date().toISOString(),
        };

        const { error: insErr } = await supabase.from('expenses').upsert(insertPayload, { onConflict: 'id' });
        if (insErr) {
          console.warn(`  Warning inserting expense "${item.title}":`, insErr.message);
        } else {
          console.log(`  Migrated expense: "${item.title}" (₹${item.amount})`);
        }
      }
    } catch (parseErr) {
      console.warn('  Failed parsing sys-expenses JSON:', parseErr.message);
    }
  }

  // 2. VACATE 6 DUPLICATE SYNTHETIC RECEIPTS (SAME STUDENT)
  console.log('\n2. Vacating duplicate synthetic receipts for the same students...');
  const duplicateReceipts = [
    { receipt_no: 1089, student: 'Riddhim bore', seat: 13 },
    { receipt_no: 1064, student: 'SACHIN', seat: 74 },
    { receipt_no: 1074, student: 'RIYA', seat: 108 },
    { receipt_no: 1037, student: 'Isha arya', seat: 141 },
    { receipt_no: 1028, student: 'Siddharth', seat: 203 },
    { receipt_no: 1012, student: 'PAWAN RAWAT', seat: 293 },
  ];

  for (const item of duplicateReceipts) {
    const { error } = await supabase
      .from('receipts')
      .update({
        is_vacated: true,
        end_date: '2026-11-25',
      })
      .eq('receipt_no', item.receipt_no);

    if (error) {
      console.error(`  Error vacating Receipt #${item.receipt_no} (Seat ${item.seat}):`, error.message);
    } else {
      console.log(`  ✓ Vacated duplicate synthetic Receipt #${item.receipt_no} (${item.student}, Seat ${item.seat})`);
    }
  }

  // 3. RESOLVE 7 CONFLICTING SEATS (HONOR LIVE CASH/ONLINE PAYMENTS)
  console.log('\n3. Resolving 7 conflicting seats by vacating older synthetic recovery receipts...');
  const conflictingReceipts = [
    { receipt_no: 1126, syntheticStudent: 'AKHIL', seat: 33, activeHolder: 'Abhishek (#885)' },
    { receipt_no: 1007, syntheticStudent: 'MADHURI NEGI', seat: 91, activeHolder: 'Shrishti (#897)' },
    { receipt_no: 1072, syntheticStudent: 'NISHA', seat: 143, activeHolder: 'Parikshit (#893)' },
    { receipt_no: 1075, syntheticStudent: 'SARTHAK', seat: 150, activeHolder: 'Mahima (#898)' },
    { receipt_no: 1032, syntheticStudent: 'ANKIT', seat: 155, activeHolder: 'Anannya (#904)' },
    { receipt_no: 1035, syntheticStudent: 'HIMANSHU', seat: 168, activeHolder: 'Vanshika (#884)' },
    { receipt_no: 1119, syntheticStudent: 'AJAY', seat: 242, activeHolder: 'Aashna (#882)' },
  ];

  for (const item of conflictingReceipts) {
    const { error } = await supabase
      .from('receipts')
      .update({
        is_vacated: true,
        end_date: '2026-11-25',
      })
      .eq('receipt_no', item.receipt_no);

    if (error) {
      console.error(`  Error vacating Receipt #${item.receipt_no} (Seat ${item.seat}):`, error.message);
    } else {
      console.log(`  ✓ Resolved Seat ${item.seat}: Vacated synthetic #${item.receipt_no} (${item.syntheticStudent}), active holder is now ${item.activeHolder}`);
    }
  }

  // 4. PRE-SEED SEATS FOR SECONDARY LIBRARIES
  console.log('\n4. Pre-seeding 50 seats for secondary libraries...');
  const secondaryLibs = [
    { name: 'Testing Library 2 (Target Study Hub)', id: '7cea5ac9-4eaf-4609-bac2-af07fd054534' },
    { name: 'Testing Library -1', id: 'db56cdb5-fa33-4f9d-b92f-549250b15236' },
    { name: 'Apex library hub', id: '563d5cfa-17f7-4bfb-8974-93d89b3a39bc' },
    { name: 'Apex', id: '5034139c-7961-4246-abbc-db790ad34ae7' },
  ];

  for (const lib of secondaryLibs) {
    const { count } = await supabase
      .from('seats')
      .select('*', { count: 'exact', head: true })
      .eq('library_id', lib.id);

    if (!count || count === 0) {
      const seatsToInsert = Array.from({ length: 50 }, (_, i) => ({
        library_id: lib.id,
        seat_number: i + 1,
      }));
      const { error: seedErr } = await supabase.from('seats').insert(seatsToInsert);
      if (seedErr) {
        console.warn(`  Warning seeding seats for ${lib.name}:`, seedErr.message);
      } else {
        console.log(`  ✓ Pre-seeded 50 seats for ${lib.name} (${lib.id})`);
      }
    } else {
      console.log(`  ✓ ${lib.name} already has ${count} seats.`);
    }
  }

  console.log('\n=== MIGRATION COMPLETED SUCCESSFULLY ===');
}

runMigration().catch(err => {
  console.error('Fatal migration error:', err);
  process.exit(1);
});
