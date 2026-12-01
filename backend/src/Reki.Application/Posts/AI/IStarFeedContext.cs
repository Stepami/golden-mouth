namespace Reki.Application.Posts.AI;

public interface IStarFeedContext
{
    string GetContextPrompt();

    string GetPostPrompt();
}
