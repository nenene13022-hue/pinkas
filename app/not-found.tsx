import { AppLink } from "@/lib/hash-router";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-2 text-3xl font-bold">העמוד הזה לא במחברת</h1>
      <p className="mt-2 text-muted-foreground">הקורס או השיעור לא נמצאו. אפשר לחזור לרשימת הקורסים.</p>
      <AppLink href="/" className={`${buttonVariants()} mt-6 inline-flex h-11 px-4`}>
        אל דף הבית
      </AppLink>
    </div>
  );
}
