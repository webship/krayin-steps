<?php
/**
 * The test data of the step pack, made with the application's own classes.
 *
 * Run from the root of the site (the build script copies it there and removes it after):
 *   php webship-test-setup.php setup    the roles, the group, the accounts and the made-up CRM data
 *   php webship-test-setup.php users    the roles, the group and the accounts only (again, with the password)
 *   php webship-test-setup.php counts   what the site holds, one "name: count" per line, to compare runs
 *   php webship-test-setup.php tidy     remove what a stopped run left behind (everything named "Webship test ...")
 *   php webship-test-setup.php cancel   disable the accounts manager and sales (their records stay; administrator is the site's own)
 *
 * The password of the accounts is read from the file WEBSHIP_TEST_PASSWORD_FILE names (only its owner reads it);
 * it never appears on a command line. Every name, address and amount is made up.
 */

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

require __DIR__.'/vendor/autoload.php';
$app = require __DIR__.'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

const TEST_PREFIX = 'Webship test';

$command = $argv[1] ?? 'setup';

/** The password of the accounts, from its file. */
function account_password(): string
{
    $file = getenv('WEBSHIP_TEST_PASSWORD_FILE') ?: '';
    if ($file === '' || ! is_readable($file)) {
        fwrite(STDERR, "WEBSHIP_TEST_PASSWORD_FILE does not name a readable file.\n");
        exit(1);
    }

    $password = trim((string) file_get_contents($file));
    if (strlen($password) < 8) {
        fwrite(STDERR, "The password must be at least 8 characters.\n");
        exit(1);
    }

    return $password;
}

/** A role by name: made, or brought back to these permissions. */
function ensure_role(string $name, string $description, string $type, array $permissions): int
{
    $values = ['description' => $description, 'permission_type' => $type, 'permissions' => $type === 'all' ? null : json_encode($permissions)];
    $role = DB::table('roles')->where('name', $name)->first();
    if ($role) {
        DB::table('roles')->where('id', $role->id)->update($values + ['updated_at' => now()]);

        return (int) $role->id;
    }

    return (int) DB::table('roles')->insertGetId(['name' => $name] + $values + ['created_at' => now(), 'updated_at' => now()]);
}

/** The roles, the group and the three accounts. */
function make_users(): array
{
    $password = Hash::make(account_password());

    // The installer's Administrator role (id 1), everything.
    $adminRole = (int) (DB::table('roles')->where('permission_type', 'all')->orderBy('id')->value('id') ?? 1);

    // Everything but the settings.
    $managerRole = ensure_role('Sales Manager', 'Leads, quotes, mail, activities, contacts and products; no settings.', 'custom', [
        'dashboard',
        'leads', 'leads.create', 'leads.create.quick-create', 'leads.view', 'leads.edit', 'leads.delete',
        'quotes', 'quotes.create', 'quotes.create.quick-create', 'quotes.mail', 'quotes.edit', 'quotes.print', 'quotes.delete',
        'mail', 'mail.inbox', 'mail.draft', 'mail.outbox', 'mail.sent', 'mail.trash', 'mail.compose', 'mail.compose.quick-create', 'mail.view', 'mail.edit', 'mail.delete',
        'activities', 'activities.create', 'activities.edit', 'activities.delete',
        'contacts', 'contacts.persons', 'contacts.persons.create', 'contacts.persons.create.quick-create', 'contacts.persons.edit', 'contacts.persons.delete', 'contacts.persons.view',
        'contacts.organizations', 'contacts.organizations.create', 'contacts.organizations.create.quick-create', 'contacts.organizations.edit', 'contacts.organizations.delete',
        'products', 'products.create', 'products.create.quick-create', 'products.edit', 'products.delete', 'products.view',
    ]);

    // Leads, contacts, activities and mail; no deletes, no quotes, no settings.
    $salesRole = ensure_role('Sales', 'Leads, contacts, activities and mail; no deletes, no quotes, no settings.', 'custom', [
        'dashboard',
        'leads', 'leads.create', 'leads.view', 'leads.edit',
        'mail', 'mail.inbox', 'mail.sent', 'mail.compose', 'mail.view',
        'activities', 'activities.create', 'activities.edit',
        'contacts', 'contacts.persons', 'contacts.persons.create', 'contacts.persons.edit', 'contacts.persons.view',
        'contacts.organizations',
        'products', 'products.view',
    ]);

    $group = DB::table('groups')->where('name', 'Sales Team')->value('id');
    if (! $group) {
        $group = DB::table('groups')->insertGetId(['name' => 'Sales Team', 'description' => 'The sales people.', 'created_at' => now(), 'updated_at' => now()]);
    }

    $accounts = [
        // The installer's first account (id 1) becomes the administrator: its seeded address and password go.
        'administrator' => ['id' => 1, 'name' => 'Ada Admin', 'role_id' => $adminRole, 'view_permission' => 'global'],
        'manager' => ['name' => 'Mina Manager', 'role_id' => $managerRole, 'view_permission' => 'group'],
        'sales' => ['name' => 'Sam Sales', 'role_id' => $salesRole, 'view_permission' => 'individual'],
    ];

    $ids = [];
    foreach ($accounts as $handle => $account) {
        $email = $handle.'@example.com';
        $values = [
            'name' => $account['name'],
            'email' => $email,
            'password' => $password,
            'role_id' => $account['role_id'],
            'status' => 1,
            'view_permission' => $account['view_permission'],
            'updated_at' => now(),
        ];
        $id = $account['id'] ?? DB::table('users')->where('email', $email)->value('id');
        if ($id && DB::table('users')->where('id', $id)->exists()) {
            DB::table('users')->where('id', $id)->update($values);
        } else {
            $id = DB::table('users')->insertGetId($values + ['created_at' => now()]);
        }
        $ids[$handle] = (int) $id;
    }

    foreach (['manager', 'sales'] as $handle) {
        DB::table('user_groups')->updateOrInsert(['user_id' => $ids[$handle], 'group_id' => $group]);
    }

    // The installer was told not to make an account; it is done now, so it marks itself installed.
    file_put_contents(storage_path('installed'), 'Installed by the Webship test setup');
    app(\Webkul\Installer\Helpers\DatabaseManager::class)->markInstallationCompleted();
    app(\Webkul\Installer\Helpers\DatabaseManager::class)->clearInstallationInProgress();

    echo 'Accounts: '.implode(', ', array_keys($ids))."\n";

    return $ids;
}

/** The made-up CRM data: organizations, persons, products, leads in the stages of the default pipeline, one activity. */
function make_data(array $users): void
{
    if (DB::table('leads')->where('title', 'Bluefield website refresh')->exists()) {
        echo "The made-up data is there already.\n";

        return;
    }

    $organizations = app(\Webkul\Contact\Repositories\OrganizationRepository::class);
    $persons = app(\Webkul\Contact\Repositories\PersonRepository::class);
    $products = app(\Webkul\Product\Repositories\ProductRepository::class);
    $leads = app(\Webkul\Lead\Repositories\LeadRepository::class);

    $org = [];
    foreach (['Bluefield Trading' => 'administrator', 'Cedar Works' => 'sales'] as $name => $owner) {
        $org[$name] = $organizations->create(['entity_type' => 'organizations', 'name' => $name, 'user_id' => $users[$owner]])->id;
    }

    $person = [];
    foreach ([
        ['Lina Hart', 'lina.hart@example.com', '+15550101', 'Bluefield Trading', 'administrator', 'Buyer'],
        ['Omar Vale', 'omar.vale@example.org', '+15550102', 'Cedar Works', 'sales', 'Director'],
        ['Maya Stone', 'maya.stone@example.com', '+15550103', null, 'manager', 'Consultant'],
    ] as [$name, $email, $phone, $organization, $owner, $title]) {
        $person[$name] = $persons->create([
            'entity_type' => 'persons',
            'name' => $name,
            'emails' => [['value' => $email, 'label' => 'work']],
            'contact_numbers' => [['value' => $phone, 'label' => 'work']],
            'job_title' => $title,
            'organization_id' => $organization ? $org[$organization] : null,
            'user_id' => $users[$owner],
        ])->id;
    }

    $product = [];
    foreach ([
        ['Starter Plan', 'WS-START', 49, 100, 'The plan for a small team.'],
        ['Growth Plan', 'WS-GROW', 149, 100, 'The plan for a growing team.'],
        ['Support Hours', 'WS-SUPPORT', 90, 500, 'An hour of support.'],
    ] as [$name, $sku, $price, $quantity, $description]) {
        $product[$name] = $products->create([
            'entity_type' => 'products', 'name' => $name, 'sku' => $sku, 'price' => $price, 'quantity' => $quantity, 'description' => $description,
        ])->id;
    }

    $pipeline = DB::table('lead_pipelines')->where('is_default', 1)->value('id') ?? 1;
    $stage = fn (string $code) => DB::table('lead_pipeline_stages')->where('lead_pipeline_id', $pipeline)->where('code', $code)->value('id');
    $source = DB::table('lead_sources')->orderBy('id')->value('id');
    $type = DB::table('lead_types')->orderBy('id')->value('id');

    foreach ([
        ['Bluefield website refresh', 'A new website for the shop.', 5000, 'Lina Hart', 'administrator', 'new', 'Growth Plan', 2],
        ['Cedar annual support', 'Support for the coming year.', 1800, 'Omar Vale', 'sales', 'follow-up', 'Support Hours', 20],
        ['Stone consulting', 'Advice on the sales process.', 800, 'Maya Stone', 'manager', 'prospect', 'Starter Plan', 4],
    ] as [$title, $description, $value, $personName, $owner, $stageCode, $productName, $quantity]) {
        $price = (float) DB::table('products')->where('id', $product[$productName])->value('price');
        $leads->create([
            'entity_type' => 'leads',
            'title' => $title,
            'description' => $description,
            'lead_value' => $value,
            'lead_source_id' => $source,
            'lead_type_id' => $type,
            'user_id' => $users[$owner],
            'person' => ['id' => $person[$personName]],
            'lead_pipeline_id' => $pipeline,
            'lead_pipeline_stage_id' => $stage($stageCode),
            'expected_close_date' => now()->addMonths(2)->toDateString(),
            'products' => [['product_id' => $product[$productName], 'name' => $productName, 'price' => $price, 'quantity' => $quantity]],
        ]);
    }

    $lead = DB::table('leads')->where('title', 'Bluefield website refresh')->value('id');
    $activity = DB::table('activities')->insertGetId([
        'title' => 'First call with Lina',
        'type' => 'call',
        'comment' => 'She wants a quote for the Growth Plan.',
        'schedule_from' => now()->addDay()->setTime(10, 0),
        'schedule_to' => now()->addDay()->setTime(10, 30),
        'is_done' => 0,
        'user_id' => $users['administrator'],
        'created_at' => now(),
        'updated_at' => now(),
    ]);
    DB::table('lead_activities')->insert(['activity_id' => $activity, 'lead_id' => $lead]);

    echo "Made-up data: 2 organizations, 3 persons, 3 products, 3 leads, 1 activity.\n";
}

/** What the site holds, to compare runs: a run must leave it as it found it. */
function counts(): void
{
    $rows = [
        'users' => DB::table('users')->count(),
        'roles' => DB::table('roles')->count(),
        'groups' => DB::table('groups')->count(),
        'persons' => DB::table('persons')->count(),
        'organizations' => DB::table('organizations')->count(),
        'products' => DB::table('products')->count(),
        'leads' => DB::table('leads')->count(),
        'quotes' => DB::table('quotes')->count(),
        // The changelog entries of a lead (type system) stay when a lead is deleted: only the activities people make count.
        'activities' => DB::table('activities')->where('type', '!=', 'system')->count(),
        'emails' => DB::table('emails')->count(),
        'pipelines' => DB::table('lead_pipelines')->count(),
        'stages' => DB::table('lead_pipeline_stages')->count(),
        'attributes' => DB::table('attributes')->count(),
        'web forms' => DB::table('web_forms')->count(),
        'tags' => DB::table('tags')->count(),
    ];
    foreach (DB::table('leads')->orderBy('id')->get(['title', 'lead_pipeline_stage_id', 'status', 'lead_value']) as $lead) {
        $rows['lead '.$lead->title] = 'stage '.$lead->lead_pipeline_stage_id.', status '.var_export($lead->status, true).', value '.$lead->lead_value;
    }
    foreach ($rows as $name => $value) {
        echo "$name: $value\n";
    }
}

/** Remove what a stopped run left behind: everything named "Webship test ...". */
function tidy(): void
{
    $like = TEST_PREFIX.'%';
    $removed = [];
    $removed['leads'] = DB::table('leads')->where('title', 'like', $like)->delete();
    $removed['quotes'] = DB::table('quotes')->where('subject', 'like', $like)->delete();
    $removed['activities'] = DB::table('activities')->where(fn ($q) => $q->where('title', 'like', $like)->orWhere('comment', 'like', $like))->delete();
    $removed['emails'] = DB::table('emails')->where('subject', 'like', $like)->delete();
    $removed['persons'] = DB::table('persons')->where('name', 'like', $like)->delete();
    $removed['organizations'] = DB::table('organizations')->where('name', 'like', $like)->delete();
    $removed['products'] = DB::table('products')->where('name', 'like', $like)->delete();
    $stages = DB::table('lead_pipelines')->where('name', 'like', $like)->pluck('id');
    DB::table('lead_pipeline_stages')->whereIn('lead_pipeline_id', $stages)->delete();
    $removed['pipelines'] = DB::table('lead_pipelines')->where('name', 'like', $like)->delete();
    $removed['roles'] = DB::table('roles')->where('name', 'like', $like)->delete();
    $removed['groups'] = DB::table('groups')->where('name', 'like', $like)->delete();
    $removed['attributes'] = DB::table('attributes')->where('name', 'like', $like)->where('is_user_defined', 1)->delete();
    $removed['web forms'] = DB::table('web_forms')->where('title', 'like', $like)->delete();
    $removed['tags'] = DB::table('tags')->where('name', 'like', $like)->delete();
    foreach ($removed as $name => $count) {
        if ($count) {
            echo "Removed $count $name.\n";
        }
    }
    echo "Tidy.\n";
}

/** Disable the accounts manager and sales: they no longer sign in, the records they own stay. */
function cancel_users(): void
{
    $count = DB::table('users')->whereIn('email', ['manager@example.com', 'sales@example.com'])->update(['status' => 0, 'updated_at' => now()]);
    echo "Disabled $count accounts (manager, sales).\n";
}

switch ($command) {
    case 'setup':
        make_data(make_users());
        break;
    case 'users':
        make_users();
        break;
    case 'counts':
        counts();
        break;
    case 'tidy':
        tidy();
        break;
    case 'cancel':
        cancel_users();
        break;
    default:
        fwrite(STDERR, "Usage: php webship-test-setup.php setup|users|counts|tidy|cancel\n");
        exit(2);
}
