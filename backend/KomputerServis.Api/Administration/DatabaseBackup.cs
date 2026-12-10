using KomputerServis.Api.Accounts;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Administration;

internal static class DatabaseBackup
{
    internal static void Create(AccountsDbContext database, string destination)
    {
        destination = Path.GetFullPath(destination);
        if (File.Exists(destination))
        {
            throw new IOException("The backup destination already exists.");
        }

        var temporary = destination + $".{Guid.NewGuid():N}.partial";
        try
        {
            var fileOptions = new FileStreamOptions { Mode = FileMode.CreateNew, Access = FileAccess.Write };
            if (!OperatingSystem.IsWindows())
            {
                fileOptions.UnixCreateMode = UnixFileMode.UserRead | UnixFileMode.UserWrite;
            }

            using (new FileStream(temporary, fileOptions)) { }

            var sourceSettings = new SqliteConnectionStringBuilder(database.Database.GetConnectionString())
            {
                Mode = SqliteOpenMode.ReadOnly, Pooling = false
            };
            using (var source = new SqliteConnection(sourceSettings.ToString()))
            using (var target = Open(temporary, SqliteOpenMode.ReadWrite))
            {
                source.Open();
                source.BackupDatabase(target);
            }

            Verify(temporary);
            File.Move(temporary, destination);
        }
        finally
        {
            File.Delete(temporary);
        }
    }

    internal static void Verify(string path)
    {
        using var connection = Open(Path.GetFullPath(path), SqliteOpenMode.ReadOnly);
        using var command = connection.CreateCommand();
        command.CommandText = "PRAGMA integrity_check;";
        if (command.ExecuteScalar() is not "ok")
        {
            throw new InvalidDataException("SQLite integrity verification failed.");
        }

        command.CommandText = "PRAGMA foreign_key_check;";
        using (var violations = command.ExecuteReader())
        {
            if (violations.Read())
            {
                throw new InvalidDataException("The backup contains foreign key violations.");
            }
        }

        command.CommandText = "SELECT COUNT(*) FROM __EFMigrationsHistory;";
        if (command.ExecuteScalar() is not long count || count == 0)
        {
            throw new InvalidDataException("The backup does not contain an application schema.");
        }
    }

    private static SqliteConnection Open(string path, SqliteOpenMode mode)
    {
        var settings = new SqliteConnectionStringBuilder { DataSource = path, Mode = mode, Pooling = false };
        var connection = new SqliteConnection(settings.ToString());
        try
        {
            connection.Open();
            return connection;
        }
        catch
        {
            connection.Dispose();
            throw;
        }
    }
}
