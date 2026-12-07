"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CrmDashboard } from "@/lib/crm";
import { User } from "@/lib/types";

export default function MarketingTeamPage() {
  const [people, setPeople] = useState<User[]>([]);
  const [dash, setDash] = useState<CrmDashboard | null>(null);

  useEffect(() => {
    api<User[]>("/api/auth/users/lookup/?role=digital_marketing").then(setPeople).catch(() => {});
    api<CrmDashboard>("/api/erp/leads/dashboard/").then(setDash).catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy dark:text-white">Digital Marketing Team</h1>
      <p className="text-sm text-slate-500">Upload performance by marketing employee. Admin can create logins from Team Manage.</p>
      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
            <th className="px-4 py-3">Employee</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Leads generated</th><th className="px-4 py-3">Converted</th>
          </tr></thead>
          <tbody>
            {people.map((p) => {
              const row = dash?.marketing_performance.find((r) => r.created_by__id === p.id);
              return (
                <tr key={p.id} className="border-t">
                  <td className="px-4 py-2 font-semibold">{p.name}<div className="text-xs text-slate-500">{p.employee_id}</div></td>
                  <td className="px-4 py-2">{p.email}</td>
                  <td className="px-4 py-2">{row?.total ?? 0}</td>
                  <td className="px-4 py-2">{row?.converted ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
