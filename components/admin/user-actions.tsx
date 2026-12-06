"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Ban, Loader2, RotateCcw, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { createUserAction, suspendUserAction } from "@/app/(app)/admin/platform-actions";

export function SuspendButton({ userId, fullName, suspended }: { userId: string; fullName: string; suspended: boolean }) {
  return suspended ? (
    <ConfirmAction
      label="Reinstate"
      title={`Reinstate ${fullName}?`}
      description="They will be able to sign in, invest, vote and list again."
      submit={(reason) => suspendUserAction(userId, false, reason)}
      icon={RotateCcw}
    />
  ) : (
    <ConfirmAction
      label="Suspend"
      title={`Suspend ${fullName}?`}
      description="They cannot sign in, invest, vote, list or review until you reinstate them."
      reasonLabel="Reason shown to the user"
      requireReason
      variant="destructive"
      submit={(reason) => suspendUserAction(userId, true, reason)}
      icon={Ban}
    />
  );
}

export function AddUserButton() {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [form, setForm] = React.useState({ full_name: "", email: "", password: "", role: "investor" as "farmer" | "investor" | "admin" });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await createUserAction(form);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast({ title: "User added", description: result.message, variant: "success" });
      setOpen(false);
      setForm({ full_name: "", email: "", password: "", role: "investor" });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <UserPlus />
        Add user
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Add a user"
        description="The account is created confirmed, so they can sign in straight away."
      >
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Full name" htmlFor="new-user-name" required>
            <Input id="new-user-name" value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
          </FormField>
          <FormField label="Email" htmlFor="new-user-email" required>
            <Input id="new-user-email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </FormField>
          <FormField label="Temporary password" htmlFor="new-user-password" required hint="At least 8 characters. Share it with them securely.">
            <Input id="new-user-password" type="password" autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
          </FormField>
          <FormField label="Role" htmlFor="new-user-role" required>
            <Select id="new-user-role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as typeof form.role })}>
              <option value="investor">Investor</option>
              <option value="farmer">Farmer</option>
              <option value="admin">Admin</option>
            </Select>
          </FormField>
          {error ? <p className="text-sm font-medium text-destructive" role="alert">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <UserPlus />}
              {busy ? "Adding…" : "Add user"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
