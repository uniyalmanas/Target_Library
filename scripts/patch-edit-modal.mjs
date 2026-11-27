import fs from 'node:fs';

const file = 'D:/library-ms/library-ms/lib/EditReceiptModal.tsx';
let content = fs.readFileSync(file, 'utf8');

const oldCode1 = 'onSuccess();\r\n      onClose();';
const newCode1 = 'onSuccess(data.receipt);\r\n      onClose();';

const oldCode2 = 'onSuccess();\n      onClose();';
const newCode2 = 'onSuccess(data.receipt);\n      onClose();';

if (content.includes(oldCode1)) {
  content = content.replace(oldCode1, newCode1);
  fs.writeFileSync(file, content, 'utf8');
  console.log('Successfully patched EditReceiptModal.tsx (CRLF)');
} else if (content.includes(oldCode2)) {
  content = content.replace(oldCode2, newCode2);
  fs.writeFileSync(file, content, 'utf8');
  console.log('Successfully patched EditReceiptModal.tsx (LF)');
} else {
  console.log('Pattern not found');
}
