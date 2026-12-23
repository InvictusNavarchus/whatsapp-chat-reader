import { useEffect, useState } from 'react';

function size(bytes: number) {
	return bytes >= 2 ** 30
		? `${(bytes / 2 ** 30).toFixed(1)} GiB`
		: bytes >= 2 ** 20
			? `${(bytes / 2 ** 20).toFixed(1)} MiB`
			: `${Math.ceil(bytes / 1024)} KiB`;
}

export default function StorageStatus({ chatCount }: { chatCount: number }) {
	const [persistent, setPersistent] = useState<boolean>();
	const [usage, setUsage] = useState('Estimate unavailable');
	const [requesting, setRequesting] = useState(false);
	const [notice, setNotice] = useState('');
	const storage = navigator.storage;

	useEffect(() => {
		let active = true;
		storage
			?.persisted?.()
			.then((value) => {
				if (active) setPersistent(value);
			})
			.catch(() => {
				if (active) setPersistent(undefined);
			});
		return () => {
			active = false;
		};
	}, []);

	// A save or deletion changes the site-wide estimate.
	// biome-ignore lint/correctness/useExhaustiveDependencies: refresh on chat count changes
	useEffect(() => {
		let active = true;
		storage
			?.estimate?.()
			.then(({ usage, quota }) => {
				if (active && usage !== undefined && quota)
					setUsage(`About ${size(usage)} of ${size(quota)} used`);
			})
			.catch(() => {
				if (active) setUsage('Estimate unavailable');
			});
		return () => {
			active = false;
		};
	}, [chatCount]);

	async function request() {
		setRequesting(true);
		try {
			const granted = await storage.persist();
			setPersistent(granted);
			setNotice(
				granted
					? ''
					: 'Your browser declined. Keep a separate copy of important chats.',
			);
		} catch {
			setNotice(
				'Couldn’t request persistent storage. Check your browser settings.',
			);
		} finally {
			setRequesting(false);
		}
	}

	return (
		<section className="mt-6 w-full rounded-2xl border border-border-base bg-surface p-4 text-sm text-text-secondary">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h3 className="font-semibold text-text-primary">Browser storage</h3>
				<span className="text-xs">{usage}</span>
			</div>
			<p aria-live="polite" className="mt-2">
				{persistent
					? 'Persistent storage enabled. Clearing site data still removes chats.'
					: persistent === false
						? 'Best effort. Your browser may remove chats to free up space.'
						: 'Persistence status unavailable.'}
			</p>
			{!persistent && typeof storage?.persist === 'function' && (
				<button
					type="button"
					className="min-h-11 font-medium text-text-brand underline"
					disabled={requesting}
					onClick={request}
				>
					{requesting ? 'Requesting…' : 'Request persistent storage'}
				</button>
			)}
			{!persistent && notice && <p role="status">{notice}</p>}
		</section>
	);
}
