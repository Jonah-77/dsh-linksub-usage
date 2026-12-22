/** The disk and memory commit outcome cannot be determined safely. */
export class SnapshotCommitUncertainError extends Error {
	constructor(cause, rollbackError) {
		super('Snapshot commit status is uncertain', { cause });
		this.name = 'SnapshotCommitUncertainError';
		this.cause = cause;
		this.rollbackError = rollbackError;
	}
}
