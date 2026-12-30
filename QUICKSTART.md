# Trailhead Stats GitHub Action Quickstart

Welcome to the Trailhead Stats GitHub Action! This action allows you to
automatically update your Trailhead badges and points on your GitHub profile
README. We consider that you don't have a GitHub profile readme yet, otherwise,
follow the [README.md](./README.md).

## Prerequisites

- A GitHub account
- A Salesforce Trailhead account with a **public** profile
- Your Trailhead username: the last part of the address of your profile,
  `https://www.salesforce.com/trailblazer/<username>`
- 2 minutes of your time

## The easy way: the configurator

Open the [configurator](https://nabondance.github.io/Trailhead-Stats/), choose
the look of your card, then follow the steps under **Put it on your GitHub**. It
prepares everything for you, there is no YAML to write.

## By hand

### Step 1: Create your profile repository

1. Log in to your GitHub account
1. Open
   [this form](https://github.com/new?template_owner=nabondance&template_name=Trailhead-Stats-template&owner=@me&visibility=public),
   already filled in from the template. Do not fork the template: a fork does
   not show on your profile
1. Type your exact GitHub username as **Repository name**. With any other name,
   GitHub does not show it on your profile
1. Click **Create repository**

### Step 2: Add your Trailhead username

1. In your new repository, open `.github/workflows/Trailhead-Stats.yml`
1. Put your Trailhead username instead of `your_trailhead_username`
1. Commit the change

### Step 3: Run it once

1. Go to the **Actions** tab
1. Click on **Update Trailhead Stats**
1. Click on **Run workflow**, then on the green **Run workflow**
1. When the run is green, your card is on your profile. It is then updated once
   a day

If your card stops updating one day,
[turn the workflow on again](README.md#troubleshooting).

## To go further

### More configuration

To change the look of your card, open the
[configurator](https://nabondance.github.io/Trailhead-Stats/): choose your
options, then copy the step it gives into your workflow file.

You can adjust the cron schedule in the workflow file to update your stats more
or less frequently. Customize the action further if needed, based on the
action's
[documentation](https://github.com/nabondance/Trailhead-Stats?tab=readme-ov-file#inputs).

### Enhanced GitHub profile readme

You can edit your README.md to add more information about yourself, see
[GitHub's guide to profile READMEs](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-github-profile/customizing-your-profile/managing-your-profile-readme).
Don't remove the specific tag needed by the action, you can write things before
or after but not in between the tags.

## Thank you

Thank you for using Trailhead Stats GitHub Action! Happy learning and sharing
your Salesforce journey! Do not hesitate to contribute and read more on the
[Trailhead Stats](https://github.com/nabondance/Trailhead-Stats) repository.
