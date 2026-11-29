import { DurableObject } from "cloudflare:workers";

const CONTAINER_PORT = 4000;

export class ApiContainer extends DurableObject {
  async fetch(request) {
    const container = this.ctx.container;

    if (!container.running) {
      container.start({
        image: container.images.base,
        instance: "standard-1",
        enableInternet: true,
        env: {
          NODE_ENV: this.env.NODE_ENV ?? "production",
          PORT: String(CONTAINER_PORT),
          POSTGRES_HOST: this.env.POSTGRES_HOST,
          POSTGRES_PORT: String(this.env.POSTGRES_PORT ?? "5432"),
          POSTGRES_USER: this.env.POSTGRES_USER,
          POSTGRES_PASSWORD: this.env.POSTGRES_PASSWORD,
          POSTGRES_SSLMODE: this.env.POSTGRES_SSLMODE ?? "require",
          CENTRAL_DB: this.env.CENTRAL_DB ?? "sis_platform",
          SCHOOL_DB_PREFIX: this.env.SCHOOL_DB_PREFIX ?? "sis_school_",
          JWT_ACCESS_SECRET: this.env.JWT_ACCESS_SECRET,
          JWT_REFRESH_SECRET: this.env.JWT_REFRESH_SECRET,
          ACCESS_TOKEN_TTL: this.env.ACCESS_TOKEN_TTL ?? "30m",
          REFRESH_TOKEN_TTL_DAYS: String(this.env.REFRESH_TOKEN_TTL_DAYS ?? "7"),
          UPLOAD_DIR: "/app/data/uploads",
          R2_BUCKET_NAME: this.env.R2_BUCKET_NAME,
          R2_ACCOUNT_ID: this.env.R2_ACCOUNT_ID,
          R2_BUCKET_PREFIX: this.env.R2_BUCKET_PREFIX ?? "",
          AWS_ACCESS_KEY_ID: this.env.AWS_ACCESS_KEY_ID,
          AWS_SECRET_ACCESS_KEY: this.env.AWS_SECRET_ACCESS_KEY,
          SMTP_HOST: this.env.SMTP_HOST ?? "",
          SMTP_PORT: String(this.env.SMTP_PORT ?? "587"),
          SMTP_USER: this.env.SMTP_USER ?? "",
          SMTP_PASS: this.env.SMTP_PASS ?? "",
          SMTP_FROM: this.env.SMTP_FROM ?? "",
          SMS_API_URL: this.env.SMS_API_URL ?? "",
          SMS_API_KEY: this.env.SMS_API_KEY ?? "",
          SMS_SENDER_ID: this.env.SMS_SENDER_ID ?? "SIS"
        }
      });
    }

    const port = container.getTcpPort(CONTAINER_PORT);

    for (let attempt = 0; attempt < 60; attempt += 1) {
      try {
        const response = await port.fetch(`http://container/api/health`);
        if (response.status === 200) {
          await response.arrayBuffer();
          break;
        }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    return port.fetch(request);
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname.startsWith("/api/")) {
      return env.API.getByName("api").fetch(request);
    }

    return env.ASSETS.fetch(request);
  }
};
