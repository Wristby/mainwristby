import { useClients, useCreateClient, useDeleteClient } from "@/hooks/use-clients";
import { LegacyBuyerSync } from "@/components/legacy-buyer-sync";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertClientSchema } from "@shared/schema";
import { z } from "zod";
import { useToast } from "@/hooks/use-toast";
import { COUNTRIES } from "@/lib/countries";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClientDirectoryPanel } from "@/components/clients/client-directory-panel";
import type { Client } from "@shared/schema";
import { filterProfilesByType } from "@/lib/client-directory";
import {
  getClientDirectoryPath,
  getClientDirectoryScrollPosition,
  getClientDirectoryTab,
} from "@/lib/client-directory-navigation";
import { useLocation, useSearch } from "wouter";

type CreateClientFormValues = z.infer<typeof insertClientSchema>;

export default function Clients() {
  const [search, setSearch] = useState("");
  const [location, setLocation] = useLocation();
  const routeSearch = useSearch();
  const activeType = getClientDirectoryTab(routeSearch);
  const restoreScroll = getClientDirectoryScrollPosition(routeSearch);
  const { data: clients, isLoading, isError, refetch } = useClients();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const { toast } = useToast();
  const createMutation = useCreateClient();
  const deleteMutation = useDeleteClient();

  useEffect(() => {
    if (restoreScroll === null || isLoading) return;
    const scrollContainer = document.querySelector<HTMLElement>(".wm-main-scroll");
    if (!scrollContainer) return;

    const frame = window.requestAnimationFrame(() => {
      scrollContainer.scrollTop = restoreScroll;
      setLocation(getClientDirectoryPath(activeType), { replace: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeType, isLoading, restoreScroll, setLocation]);

  const defaultValues: CreateClientFormValues = {
    name: "",
    email: "",
    phone: "",
    socialHandle: "",
    website: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "",
    type: "client",
    notes: "",
    isVip: false,
  };
  const form = useForm<CreateClientFormValues>({
    resolver: zodResolver(insertClientSchema),
    defaultValues,
  });
  const selectedType = form.watch("type");
  const activeLabel = activeType === "client" ? "Client" : "Dealer";
  const selectedLabel = selectedType === "client" ? "Client" : "Dealer";

  const openCreateDialog = () => {
    form.reset({ ...defaultValues, type: activeType });
    setIsCreateOpen(true);
  };

  const onSubmit = (data: CreateClientFormValues) => {
    createMutation.mutate(data, {
      onSuccess: () => {
        setIsCreateOpen(false);
        form.reset({ ...defaultValues, type: activeType });
        toast({ title: "Success", description: `${selectedLabel} added successfully` });
      },
      onError: (err) => {
        toast({ title: "Error", description: err.message, variant: "destructive" });
      },
    });
  };

  const handleDeleteClient = (clientId: number, clientName: string, profileType: "client" | "dealer") => {
    const label = profileType === "dealer" ? "dealer" : "client";
    if (!confirm(`Delete ${clientName}? Only this ${label} profile will be removed. Linked watches and financial records will remain, but their association will be cleared. This cannot be undone.`)) return;
    deleteMutation.mutate(clientId, {
      onSuccess: () => toast({ title: `${profileType === "dealer" ? "Dealer" : "Client"} deleted`, description: "Linked watches and financial records were kept." }),
      onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
    });
  };

  const filteredClients = filterProfilesByType(clients, "client", search);
  const filteredDealers = filterProfilesByType(clients, "dealer", search);
  const activeProfiles = activeType === "client" ? filteredClients : filteredDealers;
  const clientCount = clients?.filter((client) => client.type === "client").length ?? 0;
  const dealerCount = clients?.filter((client) => client.type === "dealer").length ?? 0;
  const handleTabChange = (value: string) => {
    const nextType = value as "client" | "dealer";
    setLocation(getClientDirectoryPath(nextType), { replace: location === "/clients" && nextType === "client" });
  };

  return (
    <div className="space-y-6">
      <LegacyBuyerSync clients={clients} />
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900">Clients &amp; Dealers</h2>
          <p className="text-slate-500 mt-1">A clear view of the people and partners behind every deal.</p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button onClick={openCreateDialog} className="bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm">
              <Plus className="w-4 h-4 mr-2" />
              Add {activeLabel}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90dvh] overflow-y-auto bg-white border-slate-200 text-slate-900 sm:max-w-[680px]">
            <DialogHeader>
              <DialogTitle>Add New {selectedLabel}</DialogTitle>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="client-name">Name</Label>
                  <Input id="client-name" {...form.register("name")} className="bg-white border-slate-200" placeholder={selectedType === "dealer" ? "Dealer or company name" : "Client name"} />
                  {form.formState.errors.name && <p className="text-red-500 text-xs">{form.formState.errors.name.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="client-type">Type</Label>
                  <select 
                    id="client-type"
                    {...form.register("type")} 
                    className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  >
                    <option value="client">Client</option>
                    <option value="dealer">Dealer</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input {...form.register("email")} className="bg-white border-slate-200" placeholder="john@example.com" />
                </div>
                <div className="space-y-2">
                  <Label>Phone</Label>
                  <Input {...form.register("phone")} className="bg-white border-slate-200" placeholder="+1 (555) 000-0000" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Social Media Handle</Label>
                <Input {...form.register("socialHandle")} className="bg-white border-slate-200" placeholder="@username" />
              </div>
              <div className="space-y-2">
                <Label>Website</Label>
                <Input {...form.register("website")} className="bg-white border-slate-200" placeholder="https://example.com" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="client-address-line-1">Address line 1</Label>
                <Input id="client-address-line-1" {...form.register("addressLine1")} className="bg-white border-slate-200" autoComplete="address-line1" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="client-address-line-2">Address line 2</Label>
                <Input id="client-address-line-2" {...form.register("addressLine2")} className="bg-white border-slate-200" autoComplete="address-line2" />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="client-city">City</Label>
                  <Input id="client-city" {...form.register("city")} className="bg-white border-slate-200" autoComplete="address-level2" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="client-state">State / Province</Label>
                  <Input id="client-state" {...form.register("state")} className="bg-white border-slate-200" autoComplete="address-level1" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="client-postal-code">Postal code</Label>
                  <Input id="client-postal-code" {...form.register("postalCode")} className="bg-white border-slate-200" autoComplete="postal-code" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="client-country">Country</Label>
                  <select
                    id="client-country"
                    {...form.register("country")}
                    autoComplete="country-name"
                    className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  >
                    <option value="">Select Country</option>
                    {COUNTRIES.map(country => <option key={country} value={country}>{country}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Notes</Label>
                <Textarea {...form.register("notes")} className="bg-white border-slate-200" placeholder="Special requirements or preferences..." />
              </div>
              <div className="flex items-center space-x-2">
                <Controller
                  name="isVip"
                  control={form.control}
                  render={({ field }) => (
                    <Checkbox
                      id="isVip"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      className="border-slate-300 data-[state=checked]:bg-emerald-600"
                    />
                  )}
                />
                <Label htmlFor="isVip" className="text-sm font-medium leading-none cursor-pointer">VIP Client</Label>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)} className="border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900">Cancel</Button>
                <Button type="submit" disabled={createMutation.isPending} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                  {createMutation.isPending ? "Adding..." : `Add ${selectedLabel}`}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
        <Tabs value={activeType} onValueChange={handleTabChange}>
          <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Directory</p>
              <TabsList aria-label="Profile type" className="mt-2 h-auto rounded-lg bg-slate-100 p-1">
                <TabsTrigger value="client" className="rounded-md px-4 py-2 text-sm text-slate-600 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm">
                  Clients <span className="ml-2 text-xs text-slate-400">{clientCount}</span>
                </TabsTrigger>
                <TabsTrigger value="dealer" className="rounded-md px-4 py-2 text-sm text-slate-600 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm">
                  Dealers <span className="ml-2 text-xs text-slate-400">{dealerCount}</span>
                </TabsTrigger>
              </TabsList>
            </div>
            <p className="text-sm text-slate-500" aria-live="polite">
              {activeProfiles?.length ?? 0} {activeType === "client" ? "clients" : "dealers"}
            </p>
          </div>
          <TabsContent value="client">
            <ClientDirectoryPanel
              profileType="client"
              profiles={filteredClients}
              search={search}
              onSearchChange={setSearch}
              isLoading={isLoading}
              isError={isError}
              onRetry={() => refetch()}
              onDelete={handleDeleteClient}
              isDeleting={deleteMutation.isPending}
            />
          </TabsContent>
          <TabsContent value="dealer">
            <ClientDirectoryPanel
              profileType="dealer"
              profiles={filteredDealers}
              search={search}
              onSearchChange={setSearch}
              isLoading={isLoading}
              isError={isError}
              onRetry={() => refetch()}
              onDelete={handleDeleteClient}
              isDeleting={deleteMutation.isPending}
            />
          </TabsContent>
      </Tabs>
      </section>
    </div>
  );
}
