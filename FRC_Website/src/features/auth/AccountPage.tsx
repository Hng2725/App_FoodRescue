import { useCallback, useState } from "react";
import { downloadFile } from "../../shared/api/files";
import { apiErrorMessage } from "../../shared/api/http";
import type { ProfileResponse, Role } from "../../shared/api/types";
import { PageHeading } from "../../shared/components/PageHeading";
import { Status } from "../../shared/components/Status";
import { UploadField } from "../../shared/components/UploadField";
import { useApiResource } from "../../shared/hooks/useApiResource";
import { authApi } from "./auth-api";
import { fieldValue, SubmitArea, TextField, useAuthForm } from "./AuthForm";
import { useSession } from "./session-store";
import { nameError } from "./validation";

const roleLabels: Record<Role, string> = { BUYER: "Người mua", MERCHANT: "Cửa hàng", ADMIN: "Quản trị", STUDENT: "Sinh viên" };

function Avatar({ id, initials }: { id: string; initials: string }) {
  const load = useCallback((signal: AbortSignal) => downloadFile(id, { auth: true, signal }), [id]);
  const image = useApiResource(load);
  return image.data ? <img className="avatar" src={image.data.url} alt="" width={80} height={80} />
    : <span className="avatar avatar-initials" aria-hidden="true">{initials}</span>;
}

function ProfileForm({ initial }: { initial: ProfileResponse["user"] }) {
  const [profile, setProfile] = useState(initial);
  const [updated, setUpdated] = useState(false);
  const [avatarFileId, setAvatarFileId] = useState<string>();
  const form = useAuthForm();
  const updateUser = useSession((session) => session.updateUser);
  const initials = profile.displayName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
  const avatarId = avatarFileId ?? profile.avatarFileId;

  return (
    <div className="profile-grid">
      <section className="surface avatar-area" aria-label="Ảnh đại diện">
        {avatarId ? <Avatar id={avatarId} initials={initials} />
          : <span className="avatar avatar-initials" aria-hidden="true">{initials}</span>}
        <UploadField category="AVATAR" label="Tải ảnh đại diện" onUploaded={(file) => {
          setAvatarFileId(file.id);
          setUpdated(false);
        }} />
      </section>
      <div className="surface">
        <div className="role-list">{profile.roles.map((role) => <span key={role}>{roleLabels[role]}</span>)}</div>
        <form noValidate onSubmit={(event) => {
          setUpdated(false);
          void form.submit(event,
            (data) => ({ displayName: nameError(fieldValue(data, "displayName").trim()) }),
            async (data) => {
              const next = await authApi.updateProfile({
                displayName: fieldValue(data, "displayName").trim(),
                phone: fieldValue(data, "phone").trim(),
                ...(avatarFileId === undefined ? {} : { avatarFileId }),
              });
              setProfile(next);
              setAvatarFileId((pendingId) => pendingId === avatarFileId ? undefined : pendingId);
              updateUser(next);
              setUpdated(true);
            });
        }}>
          <fieldset disabled={form.pending}>
            <TextField name="displayName" label="Tên hiển thị" defaultValue={initial.displayName} maxLength={120} autoComplete="name" required error={form.issues.displayName} />
            <TextField name="email" label="Email" value={profile.email} readOnly />
            <TextField name="phone" label="Số điện thoại" type="tel" defaultValue={initial.phone ?? ""} maxLength={30} autoComplete="tel" />
          </fieldset>
          {updated && <Status>Đã lưu hồ sơ.</Status>}
          <SubmitArea label="Lưu thay đổi" pending={form.pending} error={form.error} />
        </form>
      </div>
    </div>
  );
}

export default function AccountPage() {
  const profile = useApiResource(authApi.getProfile);
  return (
    <section className="page">
      <PageHeading title="Hồ sơ của tôi" />
      {profile.status === "loading" && <Status>Đang tải hồ sơ…</Status>}
      {profile.status === "error" && <Status error>{apiErrorMessage(profile.error)}</Status>}
      {profile.status === "success" && <ProfileForm key={profile.data.id} initial={profile.data} />}
    </section>
  );
}
