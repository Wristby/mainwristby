import { useQuery } from "@tanstack/react-query";
import { useInventory } from "@/hooks/use-inventory";
import { useParams, useLocation, useSearch } from "wouter";
import { Client, InventoryItem, insertClientSchema } from "@shared/schema";
import { COUNTRIES } from "@/lib/countries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Phone, Mail, Globe, User, Star, ArrowLeft, Watch, History, TrendingUp, ExternalLink, Pencil, Check, Trash2 } from "lucide-react";
import { Link } from "wouter";
import { RowLink } from "@/components/row-link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { format } from "date-fns";
import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useDeleteClient, useUpdateClient } from "@/hooks/use-clients";
import { useToast } from "@/hooks/use-toast";
import { ClientSalesHistory } from "@/components/client-sales-history";
import { getSaleAmount } from "@/lib/sale-amount";
import { getClientDirectoryReturnPath } from "@/lib/client-directory-navigation";

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val / 100);
};

export default function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const directoryReturnPath = getClientDirectoryReturnPath(useSearch());
  const { toast } = useToast();
  const [isEditOpen, setIsEditOpen] = useState(false);
  const updateClientMutation = useUpdateClient();
  const deleteClientMutation = useDeleteClient();

  const { data: clients, isLoading: isLoadingClients, isError: clientsError } = useQuery<Client[]>({
    queryKey: ["/api/clients"],
  });

  const { data: inventory, isLoading: isLoadingInventory, isError: inventoryError } = useInventory(undefined, true);

  const client = clients?.find((c) => c.id === parseInt(id));

  const form = useForm({
    resolver: zodResolver(insertClientSchema),
    defaultValues: {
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
      type: "client" as "client" | "dealer",
      notes: "",
      isVip: false,
    },
  });

  useEffect(() => {
    if (client) {
      form.reset({
        name: client.name,
        email: client.email || "",
        phone: client.phone || "",
        socialHandle: client.socialHandle || "",
        website: client.website || "",
        addressLine1: client.addressLine1 || "",
        addressLine2: client.addressLine2 || "",
        city: client.city || "",
        state: client.state || "",
        postalCode: client.postalCode || "",
        country: client.country || "",
        type: client.type as "client" | "dealer",
        notes: client.notes || "",
        isVip: client.isVip,
      });
    }
  }, [client, form]);

  if (isLoadingClients || isLoadingInventory) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (clientsError || inventoryError) {
    return (
      <div className="text-center py-12" role="alert">
        <h2 className="text-xl font-semibold text-slate-900">Unable to load client history</h2>
        <p className="mt-2 text-slate-500">Please reload to try again.</p>
        <Button variant="outline" className="mt-4" onClick={() => window.location.reload()}>Reload</Button>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-bold text-slate-900">Client not found</h2>
        <Button variant="ghost" onClick={() => setLocation(directoryReturnPath)} className="mt-4">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Clients
        </Button>
      </div>
    );
  }

  const profileRole = client.type === "dealer" ? "dealer" : "client";
  const profileRoleTitle = profileRole === "dealer" ? "Dealer" : "Client";
  const addressLocality = [
    client.city,
    [client.state, client.postalCode].filter(Boolean).join(" "),
  ].filter(Boolean).join(", ");
  const addressLines = [client.addressLine1, client.addressLine2, addressLocality].filter(Boolean);

  const onEditSubmit = (data: any) => {
    updateClientMutation.mutate({ id: client.id, ...data }, {
      onSuccess: () => {
        setIsEditOpen(false);
        toast({ title: "Success", description: `${profileRoleTitle} updated successfully` });
      },
      onError: (error: any) => {
        toast({ title: "Error", description: error.message, variant: "destructive" });
      }
    });
  };

  const handleDeleteClient = () => {
    if (!confirm(`Delete ${client.name}? Only this ${profileRole} profile will be removed. Linked watches and financial records will remain, but their ${profileRole} association will be cleared. This cannot be undone.`)) return;
    deleteClientMutation.mutate(client.id, {
      onSuccess: () => {
        toast({ title: `${profileRoleTitle} deleted`, description: "Linked watches and financial records were kept." });
        setLocation(directoryReturnPath);
      },
      onError: (error) => toast({ title: "Error", description: error.message, variant: "destructive" }),
    });
  };

  // Filter inventory related to this client
  const clientPurchases = inventory?.filter((item) => item.clientId === client.id) || [];
  const clientSales = inventory?.filter((item) => item.buyerId === client.id && item.status === "sold") || [];

  const totalValue = clientPurchases.reduce((sum, item) => sum + item.purchasePrice, 0);
  const recordedSaleAmounts = clientSales.map(getSaleAmount).filter((amount): amount is number => amount !== null);
  const missingSaleAmounts = clientSales.length - recordedSaleAmounts.length;
  const totalSpent = recordedSaleAmounts.reduce((sum, amount) => sum + amount, 0);
  const summaries = [
    { id: "purchase-count", label: `Purchases by ${profileRole}`, value: clientSales.length, icon: History },
    {
      id: "total-spent",
      label: `Total spent by ${profileRole}`,
      value: clientSales.length > 0 && recordedSaleAmounts.length === 0 ? "Not recorded" : formatCurrency(totalSpent),
      note: missingSaleAmounts > 0
        ? `${missingSaleAmounts} ${missingSaleAmounts === 1 ? "sale amount not recorded" : "sale amounts not recorded"}; excluded from total.`
        : undefined,
      icon: TrendingUp,
    },
    { id: "acquisition-count", label: `Watches acquired from ${profileRole}`, value: clientPurchases.length, icon: Watch },
    { id: "acquisition-value", label: "Acquisition value", value: formatCurrency(totalValue), icon: TrendingUp },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => setLocation(directoryReturnPath)} className="rounded-full">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 flex flex-wrap items-center gap-3 break-words">
              {client.name}
              {client.isVip && <Badge className="bg-amber-50 text-amber-600 border-amber-100">VIP</Badge>}
            </h2>
            <div className="flex items-center gap-3 text-slate-500 mt-1">
              <Badge variant="outline" className={client.type === 'dealer' ? 'text-amber-600 border-amber-200 bg-amber-50' : 'text-blue-600 border-blue-200 bg-blue-50'}>
                {client.type}
              </Badge>
              <span>•</span>
              <span className="text-sm">{profileRoleTitle} since {client.createdAt ? format(new Date(client.createdAt), "MMMM yyyy") : 'Unknown'}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="border-slate-200 text-slate-600 hover-elevate shadow-sm">
                <Pencil className="w-4 h-4 mr-2" />
                Edit
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90dvh] overflow-y-auto bg-white border-slate-200 text-slate-900 sm:max-w-[680px]">
              <DialogHeader>
                <DialogTitle>Edit {profileRoleTitle}</DialogTitle>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onEditSubmit)} className="space-y-4 pt-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Name</FormLabel>
                        <FormControl>
                          <Input {...field} className="bg-white border-slate-200" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email</FormLabel>
                          <FormControl>
                            <Input {...field} className="bg-white border-slate-200" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Phone</FormLabel>
                          <FormControl>
                            <Input {...field} className="bg-white border-slate-200" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="socialHandle"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Social Handle</FormLabel>
                          <FormControl>
                            <Input {...field} className="bg-white border-slate-200" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="website"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Website</FormLabel>
                          <FormControl>
                            <Input {...field} className="bg-white border-slate-200" placeholder="https://example.com" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="addressLine1"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Address line 1</FormLabel>
                        <FormControl><Input {...field} value={field.value || ""} autoComplete="address-line1" className="bg-white border-slate-200" /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="addressLine2"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Address line 2</FormLabel>
                        <FormControl><Input {...field} value={field.value || ""} autoComplete="address-line2" className="bg-white border-slate-200" /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="city"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>City</FormLabel>
                          <FormControl><Input {...field} value={field.value || ""} autoComplete="address-level2" className="bg-white border-slate-200" /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="state"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>State / Province</FormLabel>
                          <FormControl><Input {...field} value={field.value || ""} autoComplete="address-level1" className="bg-white border-slate-200" /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="postalCode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Postal code</FormLabel>
                          <FormControl><Input {...field} value={field.value || ""} autoComplete="postal-code" className="bg-white border-slate-200" /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="country"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Country</FormLabel>
                          <FormControl>
                            <select
                              {...field}
                              value={field.value || ""}
                              autoComplete="country-name"
                              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                            >
                              <option value="">Select Country</option>
                              {COUNTRIES.map(country => <option key={country} value={country}>{country}</option>)}
                            </select>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger className="bg-white border-slate-200">
                              <SelectValue placeholder="Select type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="bg-white border-slate-200">
                            <SelectItem value="client">Client</SelectItem>
                            <SelectItem value="dealer">Dealer</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="notes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Notes</FormLabel>
                        <FormControl>
                          <Textarea {...field} className="bg-white border-slate-200" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="isVip"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4 border-slate-200">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                          <FormLabel>
                            VIP Status
                          </FormLabel>
                        </div>
                      </FormItem>
                    )}
                  />
                  <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                    <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" className="bg-emerald-600 hover-elevate text-white" disabled={updateClientMutation.isPending}>
                      {updateClientMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Check className="w-4 h-4 mr-2" />}
                      Save Changes
                    </Button>
                  </div>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
          <Button
            variant="outline"
            onClick={handleDeleteClient}
            disabled={deleteClientMutation.isPending}
            className="border-red-200 text-red-600 hover:bg-red-50"
          >
            {deleteClientMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
            {deleteClientMutation.isPending ? "Deleting…" : "Delete"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-1 bg-white border-slate-200 shadow-sm h-fit">
          <CardHeader>
            <CardTitle className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Contact Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3 text-slate-600">
              <div className="p-2 bg-slate-100 rounded-lg">
                <Mail className="w-4 h-4 text-slate-500" />
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium uppercase">Email</p>
                <p className="text-sm">{client.email || 'No email provided'}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-slate-600">
              <div className="p-2 bg-slate-100 rounded-lg">
                <Phone className="w-4 h-4 text-slate-500" />
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium uppercase">Phone</p>
                <p className="text-sm">{client.phone || 'No phone provided'}</p>
              </div>
            </div>
            {client.socialHandle && (
              <div className="flex items-center gap-3 text-slate-600">
                <div className="p-2 bg-slate-100 rounded-lg">
                  <User className="w-4 h-4 text-slate-500" />
                </div>
                <div>
                  <p className="text-xs text-slate-400 font-medium uppercase">Social Media</p>
                  <p className="text-sm">{client.socialHandle}</p>
                </div>
              </div>
            )}
            <div className="flex items-center gap-3 text-slate-600">
              <div className="p-2 bg-slate-100 rounded-lg">
                <Globe className="w-4 h-4 text-slate-500" />
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium uppercase">Location</p>
                <p className="text-sm">{client.country || 'No location provided'}</p>
              </div>
            </div>
            {addressLines.length > 0 && (
              <div className="flex items-start gap-3 text-slate-600">
                <div className="p-2 bg-slate-100 rounded-lg">
                  <Globe className="w-4 h-4 text-slate-500" />
                </div>
                <div>
                  <p className="text-xs text-slate-400 font-medium uppercase">Address</p>
                  <p className="text-sm whitespace-pre-line">{addressLines.join("\n")}</p>
                </div>
              </div>
            )}
            {client.website && (
              <div className="flex items-center gap-3 text-slate-600">
                <div className="p-2 bg-slate-100 rounded-lg">
                  <Globe className="w-4 h-4 text-blue-500" />
                </div>
                <div>
                  <p className="text-xs text-slate-400 font-medium uppercase">Website</p>
                  <a 
                    href={client.website.startsWith('http') ? client.website : `https://${client.website}`} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="text-sm text-blue-600 hover:underline flex items-center gap-1"
                  >
                    {client.website.replace(/^https?:\/\/(www\.)?/, '')}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            )}
            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs text-slate-400 font-medium uppercase mb-2">Internal Notes</p>
              <p className="text-sm text-slate-600 italic">
                {client.notes || `No notes available for this ${profileRole}.`}
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="md:col-span-2 min-w-0 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {summaries.map(({ id, label, value, note, icon: Icon }) => (
              <Card key={id} className="bg-white border-slate-200 shadow-sm">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-500">{label}</p>
                      <p className="text-2xl font-bold text-slate-900 mt-1 break-words" data-testid={`client-summary-${id}`}>{value}</p>
                      {note && <p className="mt-2 text-xs text-slate-500">{note}</p>}
                    </div>
                    <div className="p-3 bg-emerald-50 rounded-full shrink-0">
                      <Icon className="h-6 w-6 text-emerald-600" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <ClientSalesHistory sales={clientSales} profileType={client.type} />

          <Card className="bg-white border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/50 border-b border-slate-200">
              <CardTitle className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                <Watch className="w-5 h-5 text-emerald-600" />
                Watches bought from this {profileRole}
              </CardTitle>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Watch</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Purchase Price</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {clientPurchases.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-slate-400">
                      No watches bought from this {profileRole} yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  clientPurchases.map((item) => (
                    <TableRow key={item.id} className="relative group cursor-pointer hover:bg-slate-50 transition-colors">
                      <TableCell>
                        <RowLink
                          href={`/inventory/${item.id}`}
                          label={`Open ${item.brand} ${item.model}`}
                        />
                        <div className="flex flex-col">
                          <span className="font-medium text-slate-900 group-hover:text-emerald-600 transition-colors">{item.brand}</span>
                          <span className="text-sm text-slate-500">{item.model}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-slate-500">{item.referenceNumber}</TableCell>
                      <TableCell className="font-medium text-slate-900">{formatCurrency(item.purchasePrice)}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {item.status.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="relative z-10 inline-flex">
                          <Link href={`/inventory/${item.id}`}>
                            <Button size="icon" variant="ghost">
                              <ExternalLink className="w-4 h-4 text-slate-400" />
                            </Button>
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </div>
      </div>
    </div>
  );
}
