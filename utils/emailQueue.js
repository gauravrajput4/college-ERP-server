const queue = [];
let isProcessing = false;
let jobIdCounter = 0;

const retryDelayMs = (attempt) => Number(process.env.EMAIL_RETRY_BASE_MS || 1500) * 2 ** Math.max(0, attempt - 1);
const maxAttempts = Number(process.env.EMAIL_RETRY_ATTEMPTS || 3);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const createEmailQueue = ({ handler, logger = console }) => {
  const processNext = async () => {
    if (isProcessing || !queue.length) return;
    isProcessing = true;

    const job = queue.shift();
    let lastError = null;

    try {
      for (let attempt = 1; attempt <= job.maxAttempts; attempt += 1) {
        try {
          await handler(job.payload);
          job.resolve({ id: job.id, status: "sent", attempts: attempt });
          lastError = null;
          break;
        } catch (error) {
          lastError = error;
          logger.error?.(`[email-queue] job ${job.id} failed on attempt ${attempt}: ${error.message}`);
          if (attempt < job.maxAttempts) {
            await sleep(retryDelayMs(attempt));
          }
        }
      }

      if (lastError) {
        job.reject(lastError);
      }
    } finally {
      isProcessing = false;
      if (queue.length) {
        setImmediate(processNext);
      }
    }
  };

  const enqueue = (payload) =>
    new Promise((resolve, reject) => {
      const job = {
        id: `email-${Date.now()}-${++jobIdCounter}`,
        payload,
        maxAttempts,
        resolve,
        reject,
      };
      queue.push(job);
      setImmediate(processNext);
    });

  return {
    enqueue,
    stats: () => ({ queued: queue.length, processing: isProcessing }),
  };
};
