export class RecordAccessError extends Error {
  constructor(
    public status: 400 | 401 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}
