using BunnyWarfare.Business;
using BunnyWarfare.Data;
using BunnyWarfare.Web;
using MatGame.Sdk;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace BunnyWarfare.Game;

/// <summary>Same browser cookies, guest identities and app tokens as the 3D hub.</summary>
[Authorize(AuthenticationSchemes = GameAccounts.AnyScheme)]
public sealed class SideHub(AppDbContext db, SideRooms rooms) : Hub
{
    // SignalR creates a hub instance per invocation. Keep budgets on the authenticated connection.
    private sealed class Budget(int limit, int windowMs)
    {
        private long _until;
        private int _used;

        public void Take()
        {
            var now = Environment.TickCount64;
            if (now >= _until)
            {
                _until = now + windowMs;
                _used = 0;
            }
            if (++_used > limit) throw new HubException("Kurz warten und erneut versuchen.");
        }
    }

    private sealed class Session(Player player)
    {
        public Player Player { get; } = player;
        public Budget Commands { get; } = new(25, 1000);
        public Budget Listings { get; } = new(5, 1000);
        public Budget Chat { get; } = new(5, 5000);
        public Budget Input { get; } = new(128, 1000);
    }

    private Session UserSession => Context.Items[typeof(Session)] as Session ?? throw new HubException("Bitte zuerst anmelden.");

    public override async Task OnConnectedAsync()
    {
        var actor = Players.ActorOf(Context.User!) ?? throw new HubException("Bitte zuerst anmelden.");
        var player = await PlayerLogic.EnsureAsync(db, actor, Players.IsGuest(Context.User!))
            ?? throw new HubException("Dein Spieler wurde aus BunnyWarfare entfernt.");
        Context.Items[typeof(Session)] = new Session(player);
        await base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        await rooms.LeaveAsync(Context.ConnectionId, disconnected: true);
        await base.OnDisconnectedAsync(exception);
    }

    public SideRoomDto[] ListRooms()
    {
        UserSession.Listings.Take();
        return rooms.ListRooms(UserSession.Player.Id);
    }

    public Task<SideRoomDto> Create(string map, int count, int size, int seconds, bool isPublic)
    {
        UserSession.Commands.Take();
        return rooms.CreateAsync(UserSession.Player, Context.ConnectionId, map, count, size, seconds, isPublic);
    }

    public Task<SideRoomDto> Join(string token)
    {
        UserSession.Commands.Take();
        return rooms.JoinAsync(UserSession.Player, Context.ConnectionId, token);
    }

    public Task Leave() => rooms.LeaveAsync(Context.ConnectionId, disconnected: false);

    public Task Defer() => rooms.DeferAsync(Context.ConnectionId);

    public SideRoomDto Sync()
    {
        UserSession.Listings.Take();
        return rooms.Sync(Context.ConnectionId);
    }

    private Task HostCommand(Action<SideRoom, long, DateTime> change)
    {
        UserSession.Commands.Take();
        return rooms.Apply(Context.ConnectionId, room => change(room, UserSession.Player.Id, DateTime.UtcNow));
    }

    public Task AddBot() => HostCommand((room, id, now) => room.AddBot(id, now));
    public Task RemoveTeam(int index) => HostCommand((room, id, now) => room.RemoveTeam(id, index, now));
    public Task Start() => HostCommand((room, id, now) => room.Start(id, false, now));
    public Task Rematch() => HostCommand((room, id, now) => room.Start(id, true, now));

    public Task Resume() => HostCommand((room, id, now) => room.Resume(id, now));

    public Task Surrender()
    {
        UserSession.Commands.Take();
        return rooms.Apply(Context.ConnectionId, room => room.Surrender(UserSession.Player.Id, DateTime.UtcNow));
    }

    public Task Chat(string text)
    {
        UserSession.Chat.Take();
        return rooms.Apply(Context.ConnectionId, room => room.Chat(UserSession.Player, text));
    }

    public Task Input(int turn, string action, double a, double b, string? weapon)
    {
        UserSession.Input.Take();
        return rooms.Apply(Context.ConnectionId, room => room.Input(UserSession.Player.Id, turn, action, a, b, weapon, DateTime.UtcNow));
    }
}
