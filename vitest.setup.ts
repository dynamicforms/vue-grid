import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach } from 'vitest';

import { checkVueWarnings, recordVueWarnings } from '@/test-utils/vue-warnings';

// a Vue warning fails the test that emits it, unless the test allows it with expectVueWarning; registered before
// enableAutoUnmount, so it runs after it (hooks run in reverse order) and sees the warnings of unmounting
recordVueWarnings();
afterEach(checkVueWarnings);

// a component left mounted keeps its timers, which then run after the test environment is torn down
enableAutoUnmount(afterEach);
