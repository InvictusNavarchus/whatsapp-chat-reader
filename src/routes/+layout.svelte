<script lang="ts">
import '@fontsource-variable/inter/index.css';
import '@fontsource-variable/space-grotesk/index.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import '../index.css';

import { onMount } from 'svelte';
import { dev } from '$app/env';
import { offline } from '../utils/offline-updates';

// Updating must outlive the uploader, which unmounts when a chat opens.
onMount(() => {
	if (!dev) return offline.start(window);
});

let { children } = $props();
</script>
{@render children()}
