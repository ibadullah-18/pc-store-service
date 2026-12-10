# KomputerServis

Kompüter satışı, təmiri, ehtiyat hissələri və aksesuarlar üçün veb layihə.

## Backend

.NET 10 SDK tələb olunur. Visual Studio-da KomputerServis.slnx faylını açın və KomputerServis.Api layihəsini başladın. Terminaldan işə salmaq üçün:

    dotnet run --project backend/KomputerServis.Api

Health check http://localhost:5092/health ünvanındadır. OpenAPI sənədi Development mühitində http://localhost:5092/openapi/v1.json ünvanındadır.

## Frontend

Node.js 24 və npm ilə yoxlanılır. Layihənin kökündən:

    cd frontend
    npm ci
    npm run dev

Frontend http://localhost:3000 ünvanındadır. Yoxlama üçün npm run lint və npm run build komandalarını işlədin.

## Hesablar

SQLite hesab bazasını hazırlamaq üçün layihənin kökündən EF Core CLI ilə miqrasiyanı tətbiq edin.

    dotnet ef database update --project backend/KomputerServis.Api

API işə düşəndə `POST /api/accounts/register` e-poçt, parol və profil məlumatlarını qəbul edir. Lokal nümunə üçün `backend/tests/Registration.Smoke.ps1` faylına baxın. Bu skript yeni test hesabı yaradır və təmiz, lokal API instansiyası üçün nəzərdə tutulub.

    dotnet test KomputerServis.slnx

E-poçtu təsdiqlənmiş hesab `POST /api/accounts/login` ilə HTTPS sessiyası açır və `GET /api/accounts/me` ilə profilini oxuyur. `POST /api/accounts/logout` sorğusuna `X-KomputerServis-Request: 1` başlığı əlavə edilir. `POST /api/accounts/confirm-email` Identity tərəfindən yaradılan təsdiq tokenini qəbul edir. Qeydiyyatdan sonra təsdiq məktubu göndərilir. Müştəri `POST /api/accounts/resend-confirmation` ilə yeni məktub istəyə bilər.

SMTP göndərişi üçün `AccountEmail__Host`, `AccountEmail__Port`, `AccountEmail__From` və `AccountEmail__ConfirmationPage` mühit dəyişənlərini qurun. SMTP autentifikasiyası tələb edilirsə, `AccountEmail__Username` və `AccountEmail__Password` dəyərlərini secret store vasitəsilə verin. 465 portunda birbaşa TLS, digər portlarda məcburi STARTTLS işlədilir.

`AccountEmail__ConfirmationPage` saytın HTTPS təsdiq səhifəsinin ünvanıdır. Təsdiq səhifəsi keçidin fragmentindən `id` və `token` dəyərlərini oxuyub təsdiq API-sinə göndərəcək. Frontend səhifəsi hələ qurulmayıb. İnteqrasiya testi xarici göndəriş əvəzinə məktub keçidini test daxilində tutur.

## Admin və mağaza ayarları

Mağaza ayarlarını oxumazdan əvvəl verilənlər bazası miqrasiyalarını tətbiq edin. Admin rolunu mövcud, e-poçtu təsdiqlənmiş hesaba yalnız server terminalından verin.

    dotnet run --project backend/KomputerServis.Api -- grant-admin owner@example.com

Rol veriləndən sonra həmin hesabla yenidən daxil olun. `PUT /api/admin/store/settings` mağaza adını, HTTPS loqo və ikon ünvanlarını və WhatsApp nömrəsini yeniləyir. Sorğuya `X-KomputerServis-Request: 1` başlığı əlavə edilir. Bu tam yeniləmədir. Boş loqo, ikon və ya nömrə sahəsi əvvəlki dəyəri silir. Dəyişikliklər `GET /api/store/settings` ünvanından görünür.

## Kataloq

Üç məhsul kateqoriyası mövcuddur: `computer`, `accessory`, `component`. Açıq kataloq `GET /api/catalog/products` ünvanında `category`, `q`, `page` və `pageSize` parametrlərini qəbul edir. Yalnız dərc edilmiş məhsullar görünür.

Admin məhsulları `/api/admin/catalog/products` ünvanında idarə edir. Qiymət `priceMinor` sahəsində qəpiklə saxlanılır. Məsələn, 499,90 AZN üçün 49990 göndərilir. Məhsulu dəyişmək üçün son oxunan `version` dəyəri göndərilir. Köhnə versiya ilə yazı cəhdi HTTP 409 qaytarır. Məhsulu kataloqdan gizlətmək üçün `published` sahəsini false edin.

## Sifarişlər

Giriş etmiş müştəri `POST /api/orders` sorğusunda `requestId`, `address`, istəyə bağlı `metro` və `note`, həmçinin `items` göndərir. Hər sətirdə `productId` və `quantity` tələb olunur. Qiymət kataloqdan götürülür. Eyni sifarişi təkrar göndərəndə eyni `requestId` istifadə edilir. Yazma sorğularına `X-KomputerServis-Request: 1` başlığı əlavə olunur.

`GET /api/orders` və `GET /api/orders/{id}` müştərinin öz sifarişlərini göstərir. Admin `PUT /api/admin/orders/{id}/status` vasitəsilə sifarişi təsdiqləyir, göndərilmiş və ya təhvil verilmiş kimi işarələyir. Göndərişdən əvvəl ləğv sifarişdəki məhsulları stoka qaytarır.

## Cihazlar və servis

Müştəri `/api/accounts/devices` altında bir neçə cihaz saxlaya, dəyişə və silə bilər. `type` sahəsi `laptop` və ya `desktop` qəbul edir. Marka, CPU, RAM, videokart, ana plata və yaddaş məlumatları modelə əlavə edilə bilər.

`POST /api/repairs` mövcud `deviceId` və ya sorğu daxilində `device` məlumatını, həmçinin `problem` təsvirini qəbul edir. Sonradan cihaz yenilənsə və ya silinsə, müraciətin özündə ilkin texniki məlumatlar saxlanır. Admin müraciəti `/api/admin/repairs` altında izləyir, statusu dəyişir və müştəri üçün hazırlanmış WhatsApp mətnini açır.

Servis söhbəti üçün `POST /api/repairs/{id}/messages`, ustaya ötürmək üçün `POST /api/repairs/{id}/handoff` istifadə edilir. AI-yə məlumat ötürmək üçün sorğuda `allowAiProcessing: true` verilir. API cihaz məlumatlarını, problem təsvirini və yazışmanı göndərir. Profilin telefon və e-poçt sahələri AI sorğusuna əlavə edilmir. Handoff AI deaktiv olduqda da işləyir.

AI üçün `RepairAi__Model` və secret store vasitəsilə `RepairAi__ApiKey` konfiqurasiya edilir. API açarı testlərdə istifadə edilmir. İnteqrasiya testi provayderin HTTP cavabını imitasiya edir.

## PC yığımı

`GET /api/pc-builds/parts` yığım üçün texniki məlumatı olan dərc edilmiş hissələri göstərir. `POST /api/pc-builds/check` sorğusuna `productIds` göndərilir. Server CPU soketini, adminin qeyd etdiyi ana plata və CPU uyğunluğunu, RAM standartını, kasa ölçülərini, videokart uzunluğunu, soyuducu soketini, PSU ehtiyatını və stoku yoxlayır.

Yığımı sifariş etmək üçün `POST /api/orders` sorğusunda `isPcBuild: true` və hər hissəyə `quantity: 1` göndərilir. Sifariş zamanı uyğunluq və stok yenidən yoxlanır. Admin texniki məlumatı `PUT /api/admin/catalog/products/{id}/pc-spec` ünvanından idarə edir.

Admin ölçülmüş oyun nəticələrini `POST /api/admin/pc-builds/benchmarks` vasitəsilə əlavə edə bilər. Nəticədə oyun adı, çözünürlük, qrafik ayarı, orta FPS və HTTPS mənbə ünvanı saxlanır. Nəticə yalnız həmin səkkiz hissə və onların cari texniki məlumatı ilə uyğunlaşanda göstərilir.

Google girişini aktivləşdirmək üçün `Authentication__Google__ClientId` və `Authentication__Google__ClientSecret` verilir. Google OAuth tətbiqində açıq HTTPS API ünvanının `/signin-google` yolu icazəli geri çağırış kimi qeyd olunur. `GET /api/accounts/google/start` axını başladır. `/finish` ilk girişdə profil tələb edirsə, `POST /api/accounts/google/complete` qeydiyyat profili ilə çağırılır. Eyni e-poçtlu mövcud hesab avtomatik birləşdirilmir.

Admin rəsmi model şəklinin HTTPS ünvanını `PUT /api/admin/device-model-images` vasitəsilə qeyd edə bilər. Şəkil cihazın növü, markası və modelinə görə seçilir. Uyğun qeyd yoxdursa, cihaz cavabında `imageUrl` boş olur.

## Lokal Docker

    docker compose -f compose.backend.yaml up --build --wait

Miqrasiya xidməti uğurla bitdikdən sonra API lokal `http://127.0.0.1:51994` ünvanında işə düşür. `/health` prosesin işləməsini, `/health/ready` isə bazanın hazır olmasını göstərir. SQLite bazası və sessiya açarları Docker volume-da saxlanılır. Host portunu `KOMPUTERSERVIS_BACKEND_PORT` ilə dəyişmək olar.

Bu Compose konfiqurasiyası lokal yoxlama üçündür. Açıq mühitdə autentifikasiya, Google callback və müştəri trafiki etibarlı HTTPS ünvanı üzərindən qurulmalıdır. SQLite quruluşu bir API instansiyası üçündür.

Parol bərpası üçün `AccountEmail__PasswordResetPage` HTTPS səhifəsini konfiqurasiya edin. `POST /api/accounts/forgot-password` təsdiqlənmiş parollu hesab üçün keçid hazırlayır. `POST /api/accounts/reset-password` səhifənin fragmentdən oxuduğu `id`, `token` və yeni `password` dəyərlərini qəbul edir. Uğurlu bərpadan sonra istifadə edilmiş token etibarsız olur.

İstehsalda API proksi arxasında işləyirsə, `ReverseProxy__KnownProxy` ilə birbaşa proksinin IP ünvanını, `AllowedHosts` ilə isə açıq host adını təyin edin. Proksi `Host` dəyərini saxlamalı və HTTPS sxemini və müştəri IP-sini ötürməlidir. GitHub backend axını Release testlərini və Docker readiness yoxlamasını hər pull request və main push-da işlədir.

Sifariş detalları status dəyişikliklərinin tarixçəsini göstərir. Admin detal sorğusu çatdırılma üçün müştərinin əlaqə nömrəsini də qaytarır.

Səbət üçün `GET /api/basket` və `PUT /api/basket` istifadə edilir. Dəyişiklik üçün son oxunan `version` və `items` göndərilir. `POST /api/basket/checkout` səbətin həmin versiyasını sifarişə çevirir və uğurlu əməliyyatda səbəti boşaldır. Sifariş yazılmadıqda səbət və stok saxlanılır. Admin sifariş siyahısında `status`, `page` və `pageSize` filtrləri var. `completed` statusu təhvil verilmiş sifarişi ifadə edir.

## Kampaniyalar və bannerlər

Admin `/api/admin/promotions` vasitəsilə faiz endirimi yaradır və dəyişir. Kod boşdursa, kampaniya uyğun sifarişlərə avtomatik tətbiq edilir. Kod göndərilmədikdə uyğun avtomatik kampaniyalar arasından ən yüksək faiz seçilir. Bir sifarişə bir endirim tətbiq edilir. Kampaniya üçün aktiv tarix aralığı, minimum səbət məbləği və maksimum istifadə sayı verilə bilər. İstifadə sayı sifariş yaradıldıqda artır və sifariş ləğv ediləndə geri açılmır.

`POST /api/basket/quote` səbətdəki cari qiymətləri, endirimi və yekunu göstərir. İstəyə bağlı `promoCode` həm qiymət təklifində, həm də checkout sorğusunda göndərilir. Son qiymət sifariş yaradılarkən yenidən hesablanır. Məbləğlər qəpiklə qaytarılır.

Admin bannerləri `/api/admin/banners` vasitəsilə yaradır, planlaşdırır, sıralayır və silir. Açıq `GET /api/store/banners` yalnız hazırda aktiv bannerləri qaytarır.

Banner ayarlarında `width` və `height`, `imageFit`, `focalX` və `focalY`, həmçinin `buttonLabel` və `buttonLinkUrl` istifadə oluna bilər. Keçidlər sayt daxilindəki yol və ya xarici HTTPS ünvanı qəbul edir. `promotionId` verilərsə, banner bağlı kampaniya aktiv olduğu müddətdə göstərilir.

Saxlanmış ünvanlar `/api/accounts/addresses` altında idarə olunur. Səbət checkout-u əl ilə daxil edilmiş ünvan və ya `savedAddressId` qəbul edir. Ünvan sonradan dəyişsə və ya silinsə, sifarişdə ilkin ünvan qalır.

## Məhsul məzmunu

Admin marka və filtrləri `/api/admin/catalog/brands/{slug}` və `/api/admin/catalog/filters/{key}` vasitəsilə idarə edir. Məhsula marka, sərbəst etiket-dəyər detalları, şəkil və video URL-ləri və filtr dəyərləri `PUT /api/admin/catalog/products/{id}/content` ilə əlavə olunur. Kataloq `brand` və təkrarlana bilən `filter=key:value` parametrlərini qəbul edir. Bir və ya iki məhsul qaldıqda cavab `stockRemainingAlert` qaytarır.

## İşçi icazələri və dashboard

Administrator `/api/admin/staff` vasitəsilə təsdiqlənmiş hesabı işçi kimi əlavə edir və modul icazələrini seçir. İcazənin geri alınması aktiv sessiyaya dərhal tətbiq olunur. `GET /api/admin/dashboard` Bakı vaxtı ilə gün, həftə və ay üzrə sifariş və təmir sayını, təhvil verilmiş sifarişlərin yekun məbləğini, servis statuslarını və backend readiness vəziyyətini göstərir.

Admin `/api/admin/site/pages/{slug}` ünvanında şərtlər və digər mətn səhifələrini qaralama və ya dərc edilmiş vəziyyətdə saxlayır. Açıq `/api/store/pages` yalnız dərc edilmiş səhifələri qaytarır. Footer üçün telefonlar, e-poçt, ünvan, sosial media və sayt keçidləri `/api/admin/site/footer` vasitəsilə idarə olunur. İlkin məzmun daxil edilmir.

## AI axtarışı və Google Analytics

`POST /api/catalog/search` sorğusuna `query` və istəyə bağlı `useAi` göndərilir. `CatalogAi__Model` və `CatalogAi__ApiKey` qoşulduqda AI axtarış sözləri təklif edir. Nəticələr həmişə dərc edilmiş kataloq məhsullarından seçilir. AI əlçatan olmadıqda adi mətn axtarışı işləyir.

`GET /api/admin/dashboard/analytics` GA4 Data API-dən son 30 günün ziyarətçi və sessiya sayını, trafik mənbələrini və son 30 dəqiqənin aktiv istifadəçi göstəricisini oxuyur. `Analytics__PropertyId` və həmin GA4 property-sinə oxuma icazəsi olan Google Application Default Credentials istifadə edilir. Frontend GA4 hadisələrini ayrıca göndərməlidir. Canlı statistika əlçatan olmadıqda API vəziyyəti qaytarır.

## İlkin ana səhifə və demo kataloq

Frontend serveri standart olaraq lokal backend-i `http://127.0.0.1:51994` ünvanında oxuyur. Başqa backend üçün `STORE_API_URL` mühit dəyişənini təyin edin. Lokal Docker kataloquna demo məhsulları əlavə etmək üçün aşağıdakı əmrdən istifadə olunur.

    docker compose -f compose.backend.yaml exec -T -e DemoCatalog__Enabled=true api dotnet KomputerServis.Api.dll seed-demo-catalog

Demo qiymətlər və stok nümunə məlumatıdır. Əmr mövcud demo SKU-larını dəyişmir və təkrar icrada dublikat yaratmır.

## Nağd ödəniş və əməliyyat izləmə

`PUT /api/admin/orders/{id}/cash` sifarişin yekun məbləğini qəpiklə `amountMinor` sahəsində qəbul edir. Əməliyyat `cash-payments` icazəsi tələb edir və yalnız göndərilmiş və ya təhvil verilmiş sifariş üçün işləyir. Eyni təsdiqin təkrarı yeni ödəniş yaratmır. Dashboard çatdırılmış sifarişlərin məbləğini və faktiki qəbul edilmiş nağd pulu ayrı göstərir.

Yeni təsdiqlənməmiş sifarişlərin rezervi standart olaraq 24 saatdır. `Orders__ReservationHours` ilə 1–168 saat aralığında dəyişdirilir. Rezerv vaxtı keçən sifariş işçi tərəfindən təsdiqlənə bilmir. Arxa plan servisi onun stokunu qaytarır və statusunu `expired` edir. Əvvəlki sifarişlərə geriyə doğru rezerv müddəti tətbiq edilmir.

`GET /api/admin/audit` qiymət və stok, sifariş statusu, nağd ödəniş, kampaniya və işçi icazəsi dəyişikliklərini aktor və sorğu ID-si ilə göstərir. `entity`, `entityId` və `beforeId` ilə süzmək və səhifələmək olar. API cavabındakı `X-Request-ID` server xəta qeydləri ilə əlaqələndirilir.

### SQLite ehtiyat nüsxəsi

    docker compose -f compose.backend.yaml exec -T api dotnet KomputerServis.Api.dll backup-db /data/backup-unique.db
    docker compose -f compose.backend.yaml exec -T api dotnet KomputerServis.Api.dll verify-backup /data/backup-unique.db

Əmr mövcud faylı əvəz etmir. Bərpanı sınaqdan keçirmək üçün nüsxəni yeni fayla köçürün və ayrı API instansiyasında `ConnectionStrings__Accounts` parametrini həmin fayla yönləndirin. İstehsal nüsxələri təhlükəsiz və əsas verilənlər bazasından ayrı saxlanmalıdır.

### Avtomatik kənar ehtiyat nüsxəsi və xəbərdarlıqlar

Docker üçün yalnız API konteynerinin oxuduğu lokal `.env.operations` faylında parametrləri təyin edin. Fayl Git tərəfindən izlənilmir.

- `OffsiteBackup__DirectoryUrl` yazma icazəsi olan özəl HTTPS WebDAV qovluğudur. URL `/` ilə bitməlidir. Saxlama təminatçısı serverdə şifrələmə və nüsxə saxlama müddəti ilə konfiqurasiya olunur.
- `OffsiteBackup__Username` və `OffsiteBackup__Password`, yaxud `OffsiteBackup__BearerToken` ilə saxlama xidmətinə giriş verilir.
- `OffsiteBackup__IntervalHours` standart olaraq 24 saatdır. Docker son uğurlu göndərişi volume-da saxlayır. Uğursuz göndəriş 15 dəqiqə sonra təkrarlanır.
- `OperationalAlerts__WebhookUrl` HTTPS bildiriş ünvanıdır. `OperationalAlerts__Format` üçün `discord`, `slack` və ya `json` seçilir. HTTP 5xx və backup xətaları bildirilir. Eyni növ hadisə beş dəqiqə ərzində təkrarlanarsa bir bildiriş göndərilir.

Ayarları verdikdən sonra `docker compose -f compose.backend.yaml up --build --wait` ilə API-ni yenidən başladın. İlk backup uğurlu göndərişi olmayan instansiyada başladıqda yoxlanılır və göndərilir. Kənar yaddaşdan endirilmiş faylı `verify-backup` əmri ilə yoxlamaq olar. Webhook və yaddaş məlumatlarını Git-ə yerləşdirməyin.
